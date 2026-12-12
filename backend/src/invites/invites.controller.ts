import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { BigIntField, PageQuery, pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, forbidden, notFound } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { hmac, randomToken } from '../common/utils/crypto';
import { IsIranMobile, normalizeIranMobile } from '../common/validators/iran';
import { AppConfig } from '../config/app-config';
import { Prisma } from '../generated/prisma/client';
import { SmsService } from '../notify/sms.service';
import { PrismaService } from '../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';

const INVITE_DAYS = 7;

class CreateInviteDto {
  @ApiProperty() @Transform(({ value }) => normalizeIranMobile(value) ?? value) @IsIranMobile() phone: string;
  @ApiProperty() @Length(3, 200) fullNameFa: string;
  @ApiProperty({ example: 'instructor' }) @IsString() roleKey: string;
  @ApiPropertyOptional({ description: 'instructor profile (speakers.id) prepared by the admin' }) @IsOptional() @BigIntField() speakerId?: bigint;
}
class InviteQuery extends PageQuery {
  @IsOptional() @IsIn(['pending', 'accepted', 'expired']) status?: 'pending' | 'accepted' | 'expired';
}

@ApiTags('staff invites')
@Controller()
export class InvitesController {
  constructor(
    private prisma: PrismaService,
    private cfg: AppConfig,
    private sms: SmsService,
    private audit: AuditService,
    private rbac: RbacService,
  ) {}

  private hash(token: string) {
    return hmac(this.cfg.get('OTP_SECRET'), `invite:${token}`);
  }

  @Get('admin/invites')
  @RequirePermission('users.manage_roles')
  async list(@Query() q: InviteQuery) {
    const now = new Date();
    const where: Prisma.StaffInviteWhereInput =
      q.status === 'accepted'
        ? { acceptedAt: { not: null } }
        : q.status === 'expired'
          ? { acceptedAt: null, expiresAt: { lte: now } }
          : q.status === 'pending'
            ? { acceptedAt: null, expiresAt: { gt: now } }
            : {};
    if (q.q) where.OR = [{ fullNameFa: { contains: q.q } }, { phone: { contains: q.q } }];
    const [items, total] = await Promise.all([
      this.prisma.staffInvite.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(q),
        select: {
          id: true,
          phone: true,
          fullNameFa: true,
          expiresAt: true,
          acceptedAt: true,
          createdAt: true,
          role: { select: { roleKey: true, nameFa: true } },
          speaker: { select: { id: true, fullNameFa: true } },
          invitedBy2: { select: { id: true, firstNameFa: true, lastNameFa: true } },
          acceptedUser: { select: { id: true, firstNameFa: true, lastNameFa: true } },
        },
      }),
      this.prisma.staffInvite.count({ where }),
    ]);
    return paged(items, total, q);
  }

  @Post('admin/invites')
  @RequirePermission('users.manage_roles')
  async create(@CurrentUser() me: AuthUser, @Body() dto: CreateInviteDto) {
    const role = await this.prisma.role.findUnique({ where: { roleKey: dto.roleKey } });
    if (!role) throw badRequest('unknown_role', 'نقش ناشناخته');
    if (role.roleKey === 'super_admin') throw badRequest('no_super_admin_invite', 'مدیر ارشد با دعوت‌نامه ساخته نمی‌شود');
    this.rbac.assertCanHandOut(me, await this.rbac.rolePermissionKeys(role.id));
    if (dto.speakerId) {
      const sp = await this.prisma.speaker.findUnique({ where: { id: dto.speakerId }, select: { userId: true } });
      if (!sp) throw badRequest('unknown_speaker', 'پروفایل مدرس پیدا نشد');
      if (sp.userId) throw badRequest('speaker_linked', 'این پروفایل مدرس قبلاً به یک کاربر وصل شده');
    }
    const token = randomToken(24);
    const inv = await this.prisma.staffInvite.create({
      data: {
        phone: dto.phone,
        fullNameFa: dto.fullNameFa,
        roleId: role.id,
        speakerId: dto.speakerId ?? null,
        tokenHash: this.hash(token),
        invitedBy: me.id,
        expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
      },
    });
    const link = `${this.cfg.get('APP_URL').replace(/\/$/, '')}/invite/${token}`;
    await this.sms.notify(dto.phone, `${dto.fullNameFa} عزیز، به‌عنوان «${role.nameFa}» در سایت IEEE دانشگاه تبریز دعوت شده‌اید:\n${link}`);
    await this.audit.log({ actorId: me.id, action: 'invite.create', entityType: 'staff_invites', entityId: inv.id, details: { phone: dto.phone, roleKey: role.roleKey } });
    // the link is returned once so the admin can also send it by hand
    return { id: inv.id, link, expiresAt: inv.expiresAt };
  }

  @Delete('admin/invites/:id')
  @RequirePermission('users.manage_roles')
  async cancel(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    const r = await this.prisma.staffInvite.updateMany({ where: { id, acceptedAt: null }, data: { expiresAt: new Date() } });
    if (!r.count) throw notFound();
    await this.audit.log({ actorId: me.id, action: 'invite.cancel', entityType: 'staff_invites', entityId: id });
    return { ok: true };
  }

  /** Invite landing page: who is invited for what. */
  @Public()
  @Get('invites/:token')
  async preview(@Param('token') token: string) {
    const inv = await this.prisma.staffInvite.findUnique({
      where: { tokenHash: this.hash(token) },
      select: { fullNameFa: true, phone: true, expiresAt: true, acceptedAt: true, role: { select: { roleKey: true, nameFa: true, nameEn: true } } },
    });
    if (!inv) throw notFound('invite_not_found', 'دعوت‌نامه پیدا نشد');
    return {
      fullNameFa: inv.fullNameFa,
      phoneHint: `${inv.phone.slice(0, 4)}***${inv.phone.slice(-4)}`,
      role: inv.role,
      expired: inv.expiresAt <= new Date(),
      accepted: !!inv.acceptedAt,
    };
  }

  /** The invited person logs in (or signs up) with the invited phone, then accepts. */
  @Post('invites/:token/accept')
  async accept(@CurrentUser() me: AuthUser, @Param('token') token: string) {
    const inv = await this.prisma.staffInvite.findUnique({ where: { tokenHash: this.hash(token) }, include: { role: true } });
    if (!inv) throw notFound('invite_not_found', 'دعوت‌نامه پیدا نشد');
    if (inv.acceptedAt) throw badRequest('invite_used', 'این دعوت‌نامه قبلاً استفاده شده');
    if (inv.expiresAt <= new Date()) throw badRequest('invite_expired', 'مهلت دعوت‌نامه تمام شده');
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: me.id }, select: { phone: true } });
    if (user.phone !== inv.phone) throw forbidden('phone_mismatch', 'این دعوت‌نامه برای شمارهٔ دیگری است؛ با همان شماره وارد شوید');

    await this.prisma.$transaction(async (tx) => {
      const used = await tx.staffInvite.updateMany({ where: { id: inv.id, acceptedAt: null }, data: { acceptedAt: new Date(), acceptedUserId: me.id } });
      if (used.count !== 1) throw badRequest('invite_used', 'این دعوت‌نامه قبلاً استفاده شده');
      await tx.userRole.upsert({
        where: { userId_roleId: { userId: me.id, roleId: inv.roleId } },
        create: { userId: me.id, roleId: inv.roleId, grantedBy: inv.invitedBy },
        update: { expiresAt: null },
      });
      if (inv.speakerId) {
        const linked = await tx.speaker.updateMany({ where: { id: inv.speakerId, userId: null }, data: { userId: me.id } });
        if (linked.count !== 1) throw badRequest('speaker_linked', 'پروفایل مدرس قبلاً به کاربر دیگری وصل شده');
      }
      await this.audit.log({ actorId: me.id, action: 'invite.accept', entityType: 'staff_invites', entityId: inv.id, details: { roleKey: inv.role.roleKey } }, tx);
    });
    this.rbac.invalidate(me.id);
    return { ok: true, role: { roleKey: inv.role.roleKey, nameFa: inv.role.nameFa } };
  }
}
