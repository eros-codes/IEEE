import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { BigIntField, PageQuery, pageArgs, paged } from '../common/dto/common.dto';
import { OptText, Text } from '../common/dto/fields';
import { badRequest, forbidden, notFound } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { IsIranMobile, normalizeIranMobile } from '../common/validators/iran';
import { Prisma } from '../generated/prisma/client';
import { MailService } from '../notify/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';

const TYPES = ['contact', 'partnership'] as const;
const STATUSES = ['new', 'in_progress', 'closed'] as const;

class ContactDto {
  @ApiProperty({ enum: TYPES, description: 'partnership = همکاری / حمایت مالی' }) @IsIn(TYPES) messageType: (typeof TYPES)[number];
  @ApiProperty() @Text(3, 200) fullName: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) organization?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() || null : value))
  @ValidateIf((_, v) => v !== null)
  @IsEmail({}, { message: 'ایمیل معتبر نیست' })
  @MaxLength(255)
  email?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() ? (normalizeIranMobile(value) ?? value) : null))
  @ValidateIf((_, v) => v !== null)
  @IsIranMobile()
  phone?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) subject?: string | null;
  @ApiProperty() @Text(10, 5000) message: string;
  @ApiPropertyOptional({ description: 'honeypot: hidden field, must stay empty' }) @IsOptional() @IsString() @MaxLength(200) website?: string;
}
class InboxQuery extends PageQuery {
  @IsOptional() @IsIn(STATUSES) status?: (typeof STATUSES)[number];
  @IsOptional() @IsIn(TYPES) type?: (typeof TYPES)[number];
  @IsOptional() @IsIn(['me']) assigned?: 'me';
}
class UpdateMessageDto {
  @ApiPropertyOptional({ enum: STATUSES }) @IsOptional() @IsIn(STATUSES) status?: (typeof STATUSES)[number];
  @ApiPropertyOptional({ type: String, nullable: true, description: 'refer to a staff member (needs at least one role)' }) @IsOptional() @BigIntField() assignedTo?: bigint | null;
}
class ReplyDto {
  @ApiProperty({ enum: ['reply', 'note'], description: 'reply = emailed to the sender; note = internal only' }) @IsIn(['reply', 'note']) kind: 'reply' | 'note';
  @ApiProperty() @Text(2, 10000) body: string;
}

const PERSON = { select: { id: true, firstNameFa: true, lastNameFa: true } };

@ApiTags('contact')
@Controller()
export class ContactController {
  constructor(
    private prisma: PrismaService,
    private mail: MailService,
    private audit: AuditService,
    private rbac: RbacService,
  ) {}

  /** Contact / partnership form. Works logged in or not; at least an email or a phone is required. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @Post('contact')
  @HttpCode(201)
  async send(@CurrentUser() u: AuthUser | undefined, @Body() d: ContactDto) {
    if (d.website) return { ok: true }; // bot filled the hidden field: pretend success, store nothing
    if (!d.email && !d.phone) throw badRequest('contact_reach', 'ایمیل یا شمارهٔ تماس را وارد کنید');
    const m = await this.prisma.contactMessage.create({
      data: {
        messageType: d.messageType,
        fullName: d.fullName,
        organization: d.organization ?? null,
        email: d.email ?? null,
        phone: d.phone ?? null,
        subject: d.subject ?? null,
        message: d.message,
        userId: u?.id ?? null,
      },
    });
    const to = await this.prisma.siteSetting.findUnique({ where: { settingKey: 'contact.notify_email' } });
    if (to?.valueFa) {
      await this.mail
        .send(
          to.valueFa,
          `پیام جدید (${d.messageType === 'partnership' ? 'همکاری' : 'تماس'}): ${d.subject ?? d.fullName}`,
          `${d.fullName}\n${d.email ?? ''} ${d.phone ?? ''}\n\n${d.message}`,
        )
        .catch(() => undefined);
    }
    return { ok: true, id: m.id };
  }

  /** messages.manage sees everything; a staff member a message was referred to sees only those. */
  private async scope(me: AuthUser): Promise<Prisma.ContactMessageWhereInput> {
    if (me.isSuperAdmin || me.permissions.includes('messages.manage')) return {};
    if (!me.roles.length) throw forbidden();
    return { assignedTo: me.id };
  }
  private async load(me: AuthUser, id: bigint) {
    const m = await this.prisma.contactMessage.findFirst({ where: { AND: [{ id }, await this.scope(me)] } });
    if (!m) throw notFound();
    return m;
  }

  @Get('admin/messages')
  async inbox(@CurrentUser() me: AuthUser, @Query() q: InboxQuery) {
    const scope = await this.scope(me);
    const where: Prisma.ContactMessageWhereInput = {
      AND: [
        scope,
        { status: q.status, messageType: q.type, assignedTo: q.assigned === 'me' ? me.id : undefined },
        q.q
          ? {
              OR: [
                { fullName: { contains: q.q, mode: 'insensitive' } },
                { subject: { contains: q.q, mode: 'insensitive' } },
                { email: { contains: q.q, mode: 'insensitive' } },
                { organization: { contains: q.q, mode: 'insensitive' } },
              ],
            }
          : {},
      ],
    };
    const [items, total, counts] = await Promise.all([
      this.prisma.contactMessage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(q),
        include: { assignedTo2: PERSON, handledBy2: PERSON, _count: { select: { contactMessageReplies: true } } },
      }),
      this.prisma.contactMessage.count({ where }),
      this.prisma.contactMessage.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
    ]);
    return { ...paged(items, total, q), counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
  }

  /** People a message can be referred to: everyone holding an unexpired role. */
  @RequirePermission('messages.manage')
  @Get('admin/messages/staff')
  async staff() {
    const now = new Date();
    const users = await this.prisma.user.findMany({
      where: { isActive: true, userRoles: { some: { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } } },
      orderBy: [{ lastNameFa: 'asc' }, { firstNameFa: 'asc' }],
      select: {
        id: true,
        firstNameFa: true,
        lastNameFa: true,
        userRoles: { where: { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, select: { role: { select: { nameFa: true } } } },
      },
    });
    return users.map(({ userRoles, ...u }) => ({ ...u, roles: userRoles.map((r) => r.role.nameFa) }));
  }

  @Get('admin/messages/:id')
  async one(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    await this.load(me, id);
    return this.prisma.contactMessage.findUniqueOrThrow({
      where: { id },
      include: {
        user: { select: { id: true, firstNameFa: true, lastNameFa: true, phone: true } },
        assignedTo2: PERSON,
        handledBy2: PERSON,
        contactMessageReplies: { orderBy: { createdAt: 'asc' }, include: { author: PERSON } },
      },
    });
  }

  @Patch('admin/messages/:id')
  async update(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: UpdateMessageDto) {
    await this.load(me, id);
    if (d.assignedTo !== undefined) {
      if (!me.isSuperAdmin && !me.permissions.includes('messages.manage')) throw forbidden();
      if (d.assignedTo !== null && !(await this.rbac.access(d.assignedTo)).roles.length) throw badRequest('assignee_not_staff', 'پیام فقط به اعضای کادر ارجاع می‌شود');
    }
    const m = await this.prisma.contactMessage.update({ where: { id }, data: { status: d.status, assignedTo: d.assignedTo, handledBy: me.id } });
    await this.audit.log({
      actorId: me.id,
      action: 'message.update',
      entityType: 'contact_messages',
      entityId: id,
      details: { status: d.status, assignedTo: d.assignedTo?.toString() ?? (d.assignedTo === null ? null : undefined) },
    });
    return m;
  }

  /** reply → emailed to the sender (needs their email); note → internal. A new message moves to in_progress. */
  @Post('admin/messages/:id/replies')
  async reply(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: ReplyDto) {
    const m = await this.load(me, id);
    let sentAt: Date | null = null;
    if (d.kind === 'reply') {
      if (!m.email) throw badRequest('no_email', 'فرستنده ایمیل نداده؛ با شماره‌اش تماس بگیرید یا یادداشت بگذارید');
      await this.mail.send(m.email, `پاسخ IEEE دانشگاه تبریز${m.subject ? ` — ${m.subject}` : ''}`, `${m.fullName} عزیز،\n\n${d.body}\n\n— شاخهٔ دانشجویی IEEE دانشگاه تبریز`);
      sentAt = new Date();
    }
    const r = await this.prisma.contactMessageReply.create({ data: { messageId: id, authorId: me.id, kind: d.kind, body: d.body, sentAt }, include: { author: PERSON } });
    await this.prisma.contactMessage.update({ where: { id }, data: { handledBy: me.id, ...(m.status === 'new' ? { status: 'in_progress' } : {}) } });
    return r;
  }
}
