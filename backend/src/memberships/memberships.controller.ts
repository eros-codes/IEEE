import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, Equals, IsArray, IsBoolean, IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequireAnyPermission, RequirePermission } from '../common/decorators/auth.decorators';
import { PageQuery, pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, conflict, notFound } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { toLatinDigits } from '../common/validators/iran';
import { Prisma } from '../generated/prisma/client';
import { SmsService } from '../notify/sms.service';
import { PrismaService } from '../prisma/prisma.service';

class ApplyDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) applicantNote?: string;
  @ApiPropertyOptional({ type: [String], example: ['robotics', 'power'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(15)
  @IsString({ each: true })
  @Matches(/^[^,]{1,40}$/, { each: true, message: 'هر علاقه حداکثر ۴۰ کاراکتر و بدون ویرگول' })
  interests?: string[];
  @ApiPropertyOptional({ description: 'global IEEE member number, if any' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? toLatinDigits(value).trim() : value))
  @Matches(/^\d{4,30}$/, { message: 'شمارهٔ عضویت IEEE فقط عدد' })
  ieeeMemberNumber?: string;
  @ApiProperty({ description: 'must be true: statute accepted' }) @IsBoolean() @Equals(true, { message: 'پذیرش اساسنامه الزامی است' }) acceptTerms: boolean;
}
class ReviewDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(0, 2000) adminNote?: string;
}
class RejectDto {
  @ApiProperty({ description: 'shown to the applicant' }) @IsString() @Length(3, 2000) adminNote: string;
}
class MembershipQuery extends PageQuery {
  @IsOptional() @IsIn(['pending', 'approved', 'rejected']) status?: string;
}

const APPLICANT = {
  select: {
    id: true,
    firstNameFa: true,
    lastNameFa: true,
    phone: true,
    email: true,
    avatarUrl: true,
    userEducation: {
      select: { studentStatus: true, studentId: true, degreeLevel: true, universityName: true, faculty: { select: { nameFa: true } }, major: { select: { nameFa: true } } },
    },
  },
};

@ApiTags('memberships')
@Controller()
export class MembershipsController {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private sms: SmsService,
  ) {}

  @Get('me/membership')
  async mine(@CurrentUser() u: AuthUser) {
    const m = await this.prisma.membership.findUnique({
      where: { userId: u.id },
      select: { id: true, status: true, ieeeMemberNumber: true, applicantNote: true, interests: true, adminNote: true, reviewedAt: true, createdAt: true, termsAcceptedAt: true },
    });
    if (!m) return null;
    // admin_note is shown to the applicant only when rejected (the reason)
    return { ...m, interests: m.interests ? m.interests.split(',') : [], adminNote: m.status === 'rejected' ? m.adminNote : null };
  }

  /** Apply, or re-apply after a rejection. Needs a completed profile. */
  @Post('me/membership')
  async apply(@CurrentUser() u: AuthUser, @Body() dto: ApplyDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { profileCompletedAt: true } });
    if (!user.profileCompletedAt) throw badRequest('profile_incomplete', 'ابتدا اطلاعات تحصیلی و محل سکونت را تکمیل کنید');
    const existing = await this.prisma.membership.findUnique({ where: { userId: u.id } });
    if (existing?.status === 'pending') throw conflict('already_pending', 'درخواست شما در حال بررسی است');
    if (existing?.status === 'approved') throw conflict('already_member', 'شما عضو شاخه هستید');
    const data = {
      status: 'pending',
      applicantNote: dto.applicantNote ?? null,
      interests: dto.interests?.map((s) => s.trim()).join(',') || null,
      ieeeMemberNumber: dto.ieeeMemberNumber ?? null,
      termsAcceptedAt: new Date(),
      adminNote: null,
      reviewedBy: null,
      reviewedAt: null,
    };
    const m = existing
      ? await this.prisma.membership.update({ where: { id: existing.id }, data: { ...data, createdAt: new Date() } })
      : await this.prisma.membership.create({ data: { userId: u.id, ...data } });
    await this.audit.log({ actorId: u.id, action: existing ? 'membership.reapply' : 'membership.apply', entityType: 'memberships', entityId: m.id });
    return { id: m.id, status: m.status };
  }

  @Get('admin/memberships')
  @RequireAnyPermission('members.review', 'members.view')
  async list(@Query() q: MembershipQuery) {
    const where: Prisma.MembershipWhereInput = { status: q.status };
    if (q.q) where.user = { OR: [{ firstNameFa: { contains: q.q } }, { lastNameFa: { contains: q.q } }, { phone: { contains: toLatinDigits(q.q) } }] };
    const [items, total, counts] = await Promise.all([
      this.prisma.membership.findMany({
        where,
        orderBy: { createdAt: q.status === 'pending' ? 'asc' : 'desc' },
        ...pageArgs(q),
        include: { user: APPLICANT, reviewedBy2: { select: { id: true, firstNameFa: true, lastNameFa: true } } },
      }),
      this.prisma.membership.count({ where }),
      this.prisma.membership.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    return { ...paged(items, total, q), counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
  }

  @Get('admin/memberships/:id')
  @RequireAnyPermission('members.review', 'members.view')
  async one(@Param('id', ParseBigIntPipe) id: bigint) {
    const m = await this.prisma.membership.findUnique({ where: { id }, include: { user: APPLICANT, reviewedBy2: { select: { id: true, firstNameFa: true, lastNameFa: true } } } });
    if (!m) throw notFound();
    return m;
  }

  @Post('admin/memberships/:id/approve')
  @RequirePermission('members.review')
  approve(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: ReviewDto) {
    return this.review(me, id, 'approved', dto.adminNote ?? null);
  }

  @Post('admin/memberships/:id/reject')
  @RequirePermission('members.review')
  reject(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: RejectDto) {
    return this.review(me, id, 'rejected', dto.adminNote);
  }

  private async review(me: AuthUser, id: bigint, status: 'approved' | 'rejected', note: string | null) {
    const r = await this.prisma.membership.updateMany({ where: { id, status: 'pending' }, data: { status, adminNote: note, reviewedBy: me.id, reviewedAt: new Date() } });
    if (!r.count) {
      const m = await this.prisma.membership.findUnique({ where: { id }, select: { status: true } });
      if (!m) throw notFound();
      throw conflict('not_pending', 'این درخواست قبلاً بررسی شده است');
    }
    const m = await this.prisma.membership.findUniqueOrThrow({ where: { id }, include: { user: { select: { phone: true, firstNameFa: true } } } });
    await this.audit.log({
      actorId: me.id,
      action: status === 'approved' ? 'membership.approve' : 'membership.reject',
      entityType: 'memberships',
      entityId: id,
      details: note ? { note } : undefined,
    });
    await this.sms.notify(
      m.user.phone,
      status === 'approved'
        ? `${m.user.firstNameFa} عزیز، عضویت شما در شاخهٔ دانشجویی IEEE دانشگاه تبریز تأیید شد. خوش آمدید!`
        : `${m.user.firstNameFa} عزیز، درخواست عضویت شما تأیید نشد. دلیل را در پنل کاربری ببینید.`,
    );
    return { id, status };
  }
}
