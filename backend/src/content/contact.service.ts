import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, forbidden, notFound } from '../common/errors';
import { Prisma } from '../generated/prisma/client';
import { MailService } from '../notify/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';
import { ContactDto, InboxQuery, ReplyDto, UpdateMessageDto } from './contact.dto';
export const PERSON = { select: { id: true, firstNameFa: true, lastNameFa: true } };

@Injectable()
export class ContactService {
  constructor(
    private prisma: PrismaService,
    private mail: MailService,
    private audit: AuditService,
    private rbac: RbacService,
  ) {}

  /** Contact / partnership form. Works logged in or not; at least an email or a phone is required. */
  async send(u: AuthUser | undefined, d: ContactDto) {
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

  public async load(me: AuthUser, id: bigint) {
    const m = await this.prisma.contactMessage.findFirst({ where: { AND: [{ id }, await this.scope(me)] } });
    if (!m) throw notFound();
    return m;
  }

  async inbox(me: AuthUser, q: InboxQuery) {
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

  async one(me: AuthUser, id: bigint) {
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

  async update(me: AuthUser, id: bigint, d: UpdateMessageDto) {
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
  async reply(me: AuthUser, id: bigint, d: ReplyDto) {
    const m = await this.load(me, id);
    let sentAt: Date | null = null;
    if (d.kind === 'reply') {
      if (!m.email) throw badRequest('no_email', 'فرستنده ایمیل نداده؛ با شماره‌اش تماس بگیرید یا یادداشت بگذارید');
      await this.mail.send(
        m.email,
        `پاسخ IEEE دانشگاه تبریز${m.subject ? ` — ${m.subject}` : ''}`,
        `${m.fullName} گرامی،\n\n${d.body}\n\n— انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز`,
      );
      sentAt = new Date();
    }
    const r = await this.prisma.contactMessageReply.create({ data: { messageId: id, authorId: me.id, kind: d.kind, body: d.body, sentAt }, include: { author: PERSON } });
    await this.prisma.contactMessage.update({ where: { id }, data: { handledBy: me.id, ...(m.status === 'new' ? { status: 'in_progress' } : {}) } });
    return r;
  }

  /** messages.manage sees everything; a staff member a message was referred to sees only those. */
  public async scope(me: AuthUser): Promise<Prisma.ContactMessageWhereInput> {
    if (me.isSuperAdmin || me.permissions.includes('messages.manage')) return {};
    if (!me.roles.length) throw forbidden();
    return { assignedTo: me.id };
  }
}
