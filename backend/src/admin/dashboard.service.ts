import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { withDetails } from '../common/details';
import { EventAccess } from '../events/event-access.service';
import { notOverWhere } from '../events/series';
import { tehranToday } from '../common/utils/date';
import { BEFORE_PUBLISHING } from '../courses/presale';
import { PrismaService } from '../prisma/prisma.service';
export const sum = (rows: { purpose: string; _sum: { amount: bigint | null } }[], purpose: string) => (rows.find((r) => r.purpose === purpose)?._sum.amount ?? 0n).toString();
/** 00:00 Tehran time on the 1st of the current Persian month. */
export function startOfPersianMonth(now: Date) {
  const day = Number(new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { timeZone: 'Asia/Tehran', day: 'numeric' }).format(now));
  const tehranMidnight = Math.floor((now.getTime() + TZ_MS) / DAY) * DAY - TZ_MS;
  return new Date(tehranMidnight - (day - 1) * DAY);
}
export const TZ_MS = 3.5 * 3600_000;
export const LIVE_REG = ['confirmed', 'pending_payment', 'waitlisted'];
export const DAY = 86_400_000;
/** Every permission that opens the admin panel (the instructor-only ones open /teach instead). */
export const ADMIN_PERMISSIONS = [
  'members.view',
  'members.review',
  'users.manage_roles',
  'events.manage',
  'events.manage_own',
  'events.checkin',
  'courses.manage',
  'courses.publish',
  'content.manage',
  'articles.review',
  'elections.manage',
  'certificates.issue',
  'certificates.revoke',
  'payments.view',
  'payments.refund',
  'payouts.manage',
  'discounts.manage',
  'messages.manage',
  'settings.manage',
  'security.view',
  'security.manage',
] as const;

@Injectable()
export class DashboardService {
  constructor(
    private prisma: PrismaService,
    private events: EventAccess,
  ) {}

  /** The sidebar's counters, polled every minute: cheap counts only. */
  async badges(u: AuthUser) {
    const has = (...p: string[]) => u.isSuperAdmin || p.some((x) => u.permissions.includes(x));
    const [memberships, messages, courses, late, refunds, articles] = await Promise.all([
      has('members.review') ? this.prisma.membership.count({ where: { status: 'pending' } }) : 0,
      has('messages.manage') ? this.prisma.contactMessage.count({ where: { status: 'new' } }) : 0,
      has('courses.publish') ? this.prisma.course.count({ where: { status: 'in_review' } }) : 0,
      // pre-sold courses past their promised day, still unpublished
      has('courses.manage') ? this.prisma.course.count({ where: { presale: true, status: { in: BEFORE_PUBLISHING }, startsOn: { lt: tehranToday() } } }) : 0,
      // pre-sale buyers waiting for their refund
      has('payments.refund') ? this.prisma.enrollment.count({ where: { status: 'active', refundRequestedAt: { not: null }, payment: { status: 'paid' } } }) : 0,
      // articles sent to the publication, not looked at yet
      has('articles.review') ? this.prisma.articleSubmission.count({ where: { status: 'received' } }) : 0,
    ]);
    return { memberships, messages, courses: courses + late, refunds, articles };
  }

  async dashboard(u: AuthUser) {
    const has = (...p: string[]) => u.isSuperAdmin || p.some((x) => u.permissions.includes(x));
    const now = new Date();
    const monthAgo = new Date(now.getTime() - 30 * DAY);
    const twoMonthsAgo = new Date(now.getTime() - 60 * DAY);
    const yearAgo = new Date(now.getTime() - 366 * DAY);
    const members = has('members.view', 'members.review');
    const events = has('events.manage', 'events.manage_own');
    const money = has('payments.view');
    const eventsWhere = this.events.manageableWhere(u);

    // each section is queried only for someone allowed to see it (null otherwise)
    const [memberships, registrations, unread, upcoming, perDay, income, recent] = await Promise.all([
      members
        ? Promise.all([
            this.prisma.membership.count({ where: { status: 'approved' } }),
            this.prisma.membership.count({ where: { status: 'approved', reviewedAt: { gte: monthAgo } } }),
            this.prisma.membership.count({ where: { status: 'pending' } }),
            this.prisma.membership.findFirst({ where: { status: 'pending' }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
            this.prisma.membership.findMany({
              where: { status: 'pending' },
              orderBy: { createdAt: 'asc' },
              take: 4,
              select: {
                id: true,
                createdAt: true,
                user: {
                  select: {
                    id: true,
                    firstNameFa: true,
                    lastNameFa: true,
                    avatarUrl: true,
                    userEducation: { select: { universityName: true, major: { select: { nameFa: true } } } },
                    userResidence: { select: { city: { select: { nameFa: true } } } },
                  },
                },
              },
            }),
          ]).then(([approved, approvedRecent, pending, oldest, queue]) => ({ approved, approvedRecent, pending, oldestPendingAt: oldest?.createdAt ?? null, queue }))
        : null,
      events
        ? Promise.all([
            this.prisma.eventRegistration.count({ where: { createdAt: { gte: monthAgo }, status: { in: LIVE_REG }, event: eventsWhere } }),
            this.prisma.eventRegistration.count({ where: { createdAt: { gte: twoMonthsAgo, lt: monthAgo }, status: { in: LIVE_REG }, event: eventsWhere } }),
          ]).then(([last30, previous30]) => ({ last30, previous30 }))
        : null,
      has('messages.manage') ? this.prisma.contactMessage.count({ where: { status: 'new' } }) : null,
      events
        ? this.prisma.event.findMany({
            where: { AND: [eventsWhere, notOverWhere(now), { status: { in: ['draft', 'published'] }, archivedAt: null }] },
            orderBy: { startsAt: 'asc' },
            take: 5,
            select: {
              id: true,
              slug: true,
              titleFa: true,
              startsAt: true,
              endsAt: true,
              status: true,
              capacity: true,
              isTeamBased: true,
              registrationOpensAt: true,
              registrationClosesAt: true,
              _count: { select: { eventRegistrations: { where: { status: 'confirmed' } }, eventTeams: true } },
            },
          })
        : null,
      events || has('courses.manage', 'courses.publish')
        ? this.prisma.$queryRaw<{ day: string; events: bigint; courses: bigint }[]>`
            SELECT d::text AS day,
                   COALESCE((SELECT count(*) FROM event_registrations r WHERE ${events} AND r.status = ANY(${LIVE_REG}) AND (r.created_at AT TIME ZONE 'Asia/Tehran')::date = d), 0) AS events,
                   COALESCE((SELECT count(*) FROM enrollments e WHERE ${has('courses.manage', 'courses.publish')} AND e.status = 'active' AND (e.enrolled_at AT TIME ZONE 'Asia/Tehran')::date = d), 0) AS courses
            FROM generate_series((${yearAgo}::timestamptz AT TIME ZONE 'Asia/Tehran')::date, (now() AT TIME ZONE 'Asia/Tehran')::date, interval '1 day') AS d`
        : null,
      money
        ? this.prisma.payment
            .groupBy({ by: ['purpose'], where: { status: 'paid', paidAt: { gte: startOfPersianMonth(now) } }, _sum: { amount: true } })
            .then((g) => ({ events: sum(g, 'event'), courses: sum(g, 'course') }))
        : null,
      has('settings.manage')
        ? this.prisma.auditLog.findMany({
            orderBy: { createdAt: 'desc' },
            take: 8,
            select: { id: true, action: true, entityType: true, entityId: true, details: true, createdAt: true, actor: { select: { firstNameFa: true, lastNameFa: true } } },
          })
        : null,
    ]);

    // manage_own sees only its own events in the chart: count those registrations separately
    let days = perDay?.map((r) => ({ day: r.day.slice(0, 10), events: Number(r.events), courses: Number(r.courses) })) ?? null;
    if (days && events && !has('events.manage')) {
      const mine = await this.prisma.eventRegistration.findMany({
        where: { createdAt: { gte: yearAgo }, status: { in: LIVE_REG }, event: eventsWhere },
        select: { createdAt: true },
      });
      const byDay = new Map<string, number>();
      for (const r of mine) {
        const k = new Date(r.createdAt.getTime() + TZ_MS).toISOString().slice(0, 10);
        byDay.set(k, (byDay.get(k) ?? 0) + 1);
      }
      days = days.map((d) => ({ ...d, events: byDay.get(d.day) ?? 0 }));
    }

    return {
      members: memberships,
      registrations,
      income,
      unreadMessages: unread,
      // capacity counts people (also in team events), so registered does too; teams is shown beside it
      upcoming: upcoming?.map(({ _count, ...e }) => ({ ...e, registered: _count.eventRegistrations, teams: e.isTeamBased ? _count.eventTeams : null })) ?? null,
      chart: days?.filter((d) => d.events || d.courses) ?? null, // only days with something; the panel fills the gaps
      recent: recent?.map(withDetails) ?? null,
    };
  }
}
