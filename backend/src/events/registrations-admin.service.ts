import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { PageQuery, pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, notFound } from '../common/errors';
import { normalizeIranMobile, toLatinDigits } from '../common/validators/iran';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventAccess } from './event-access.service';
import type { AdminRegistrationsQuery, FindUserQuery } from './events.dto';
import { RegistrationsService } from './registrations.service';

/** A CSV cell. Quotes when needed and defuses formula injection (=, +, -, @ at the start). */
export function csvCell(v: unknown) {
  const s = v === null || v === undefined ? '' : String(v);
  const formula = /^[=+\-@\t\r\n]/.test(s); // Excel skips a leading tab / line break before reading a formula
  return /[",\n\r]/.test(s) || formula ? `"${(formula ? "'" : '') + s.replace(/"/g, '""')}"` : s;
}

/** The organizers' view of registrations: list, CSV export, status changes, finding a user to add as staff. */
@Injectable()
export class RegistrationsAdminService {
  constructor(
    private prisma: PrismaService,
    private access: EventAccess,
    private regs: RegistrationsService,
  ) {}

  private async rows(eventId: bigint, q: Partial<AdminRegistrationsQuery>, page?: PageQuery) {
    const where: Prisma.EventRegistrationWhereInput = {
      eventId,
      status: q.status,
      ...(q.q
        ? { user: { OR: [{ firstNameFa: { contains: q.q } }, { lastNameFa: { contains: q.q } }, { phone: { contains: q.q } }, { email: { contains: q.q, mode: 'insensitive' } }] } }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.eventRegistration.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        ...(page ? pageArgs(page) : {}),
        include: {
          user: {
            select: {
              id: true,
              firstNameFa: true,
              lastNameFa: true,
              avatarUrl: true,
              phone: true,
              email: true,
              userEducation: { select: { studentId: true, major: { select: { nameFa: true } } } },
            },
          },
          team: { select: { id: true, name: true } },
          payment: { select: { id: true, status: true, refId: true } },
          discountCode: { select: { code: true } },
          registrationAnswers: { select: { fieldId: true, value: true } },
          _count: { select: { sessionAttendances: true } },
        },
      }),
      this.prisma.eventRegistration.count({ where }),
    ]);
    return { items, total };
  }

  async list(u: AuthUser, eventId: bigint, q: AdminRegistrationsQuery) {
    await this.access.assertManage(u, eventId);
    const { items, total } = await this.rows(eventId, q, q);
    const counts = await this.prisma.eventRegistration.groupBy({ by: ['status'], where: { eventId }, _count: { _all: true } });
    return { ...paged(items, total, q), counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
  }

  /** Excel-friendly CSV (UTF-8 with BOM) with one column per form question. */
  async csv(u: AuthUser, eventId: bigint, q: AdminRegistrationsQuery) {
    await this.access.assertManage(u, eventId);
    const e = await this.prisma.event.findUniqueOrThrow({ where: { id: eventId }, include: { eventFormFields: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } } });
    const { items } = await this.rows(eventId, q);
    const head = [
      'نام',
      'نام خانوادگی',
      'موبایل',
      'ایمیل',
      'کد دانشجویی',
      'رشته',
      'وضعیت',
      'مبلغ (ریال)',
      'کد تخفیف',
      'کد پیگیری',
      'تیم',
      'جلسات حاضر',
      'تاریخ ثبت‌نام',
      ...e.eventFormFields.map((f) => f.labelFa),
    ];
    const lines = items.map((r) => [
      r.user.firstNameFa,
      r.user.lastNameFa,
      r.user.phone,
      r.user.email,
      r.user.userEducation?.studentId,
      r.user.userEducation?.major?.nameFa,
      r.status,
      r.amount.toString(),
      r.discountCode?.code,
      r.payment?.refId,
      r.team?.name,
      r._count.sessionAttendances,
      r.createdAt.toISOString(),
      ...e.eventFormFields.map((f) => r.registrationAnswers.find((a) => a.fieldId === f.id)?.value),
    ]);
    return {
      filename: `registrations-${e.slug.replace(/[^a-z0-9-]/gi, '') || e.id}.csv`,
      body: '\uFEFF' + [head, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n'),
    };
  }

  async setStatus(u: AuthUser, regId: bigint, status: 'confirmed' | 'cancelled', note?: string | null) {
    const r = await this.prisma.eventRegistration.findUnique({ where: { id: regId }, select: { eventId: true } });
    if (!r) throw notFound();
    await this.access.assertManage(u, r.eventId);
    return this.regs.adminSetStatus(u, regId, status, note);
  }

  /** A user by exact mobile number, to add as event staff (managers of their own events can't browse the user list). */
  async findUser(u: AuthUser, eventId: bigint, q: FindUserQuery) {
    await this.access.assertManage(u, eventId);
    const phone = normalizeIranMobile(toLatinDigits(q.phone));
    if (!phone) throw badRequest('bad_phone', 'شمارهٔ موبایل معتبر نیست');
    const user = await this.prisma.user.findUnique({ where: { phone }, select: { id: true, firstNameFa: true, lastNameFa: true, phone: true, avatarUrl: true, isActive: true } });
    if (!user || !user.isActive) throw notFound('user_not_found', 'کاربری با این شماره پیدا نشد');
    const { isActive: _, ...rest } = user;
    return rest;
  }
}
