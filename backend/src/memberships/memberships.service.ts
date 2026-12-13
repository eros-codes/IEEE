import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, conflict, notFound } from '../common/errors';
import { toLatinDigits } from '../common/validators/iran';
import { Prisma } from '../generated/prisma/client';
import { SmsService } from '../notify/sms.service';
import { PrismaService } from '../prisma/prisma.service';
import { ApplyDto, MembershipQuery, RejectDto, ReviewDto } from './memberships.dto';
export const APPLICANT = {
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

@Injectable()
export class MembershipsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private sms: SmsService,
  ) {}

  async mine(u: AuthUser) {
    const m = await this.prisma.membership.findUnique({
      where: { userId: u.id },
      select: { id: true, status: true, ieeeMemberNumber: true, applicantNote: true, interests: true, adminNote: true, reviewedAt: true, createdAt: true, termsAcceptedAt: true },
    });
    if (!m) return null;
    // admin_note is shown to the applicant only when rejected (the reason)
    return { ...m, interests: m.interests ? m.interests.split(',') : [], adminNote: m.status === 'rejected' ? m.adminNote : null };
  }

  /** Apply, or re-apply after a rejection. Needs a completed profile. */
  async apply(u: AuthUser, dto: ApplyDto) {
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

  async list(q: MembershipQuery) {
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

  async one(id: bigint) {
    const m = await this.prisma.membership.findUnique({ where: { id }, include: { user: APPLICANT, reviewedBy2: { select: { id: true, firstNameFa: true, lastNameFa: true } } } });
    if (!m) throw notFound();
    return m;
  }

  public async review(me: AuthUser, id: bigint, status: 'approved' | 'rejected', note: string | null) {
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

  approve(me: AuthUser, id: bigint, dto: ReviewDto) {
    return this.review(me, id, 'approved', dto.adminNote ?? null);
  }

  reject(me: AuthUser, id: bigint, dto: RejectDto) {
    return this.review(me, id, 'rejected', dto.adminNote);
  }
}
