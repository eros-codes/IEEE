import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequireAnyPermission } from '../common/decorators/auth.decorators';
import { EventAccess } from '../events/event-access.service';
import { notOverWhere } from '../events/series';
import { PrismaService } from '../prisma/prisma.service';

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

const DAY = 86_400_000;
const LIVE_REG = ['confirmed', 'pending_payment', 'waitlisted']; // everything but cancelled
const TZ_MS = 3.5 * 3600_000; // Asia/Tehran has no daylight saving

/** 00:00 Tehran time on the 1st of the current Persian month. */
function startOfPersianMonth(now: Date) {
  const day = Number(new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { timeZone: 'Asia/Tehran', day: 'numeric' }).format(now));
  const tehranMidnight = Math.floor((now.getTime() + TZ_MS) / DAY) * DAY - TZ_MS;
  return new Date(tehranMidnight - (day - 1) * DAY);
}

/**
 * The admin home: counts, the last year of registrations (per day — the panel groups them into Persian months),
 * what is waiting for a decision, upcoming events and the latest actions. Each block is there only for someone
 * whose permissions cover it, so one endpoint serves every admin role.
 */
@ApiTags('admin · dashboard')
@Controller('admin')
export class DashboardController {
  constructor(
    private prisma: PrismaService,
    private events: EventAccess,
  ) {}

  /** The sidebar's counters, polled every minute: cheap counts only. */
  @Get('badges')
  @RequireAnyPermission(...ADMIN_PERMISSIONS)
  async badges(@CurrentUser() u: AuthUser) {
    const has = (...p: string[]) => u.isSuperAdmin || p.some((x) => u.permissions.includes(x));
    const [memberships, messages, courses] = await Promise.all([
      has('members.review') ? this.prisma.membership.count({ where: { status: 'pending' } }) : 0,
      has('messages.manage') ? this.prisma.contactMessage.count({ where: { status: 'new' } }) : 0,
      has('courses.publish') ? this.prisma.course.count({ where: { status: 'in_review' } }) : 0,
    ]);
    return { memberships, messages, courses };
  }

  @Get('dashboard')
  @RequireAnyPermission(...ADMIN_PERMISSIONS)
  async dashboard(@CurrentUser() u: AuthUser) {
    const has = (...p: string[]) => u.isSuperAdmin || p.some((x) => u.permissions.includes(x));
    const now = new Date();
    const monthAgo = new Date(now.getTime() - 30 * DAY);
    const twoMonthsAgo = new Date(now.getTime() - 60 * DAY);
    const yearAgo = new Date(now.getTime() - 366 * DAY);
    const members = has('members.view', 'members.review');
    const events = has('events.manage', 'events.manage_own');
    const money = has('payments.view');
    const eventsWhere = this.events.manageableWhere(u);

    const [approved, approvedRecent, pending, oldestPending, pendingList, regs30, regsPrev, unread, upcoming, perDay, income, recent] = await Promise.all([
      members ? this.prisma.membership.count({ where: { status: 'approved' } }) : null,
      members ? this.prisma.membership.count({ where: { status: 'approved', reviewedAt: { gte: monthAgo } } }) : null,
      members ? this.prisma.membership.count({ where: { status: 'pending' } }) : null,
      members ? this.prisma.membership.findFirst({ where: { status: 'pending' }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }) : null,
      members
        ? this.prisma.membership.findMany({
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
          })
        : null,
      events ? this.prisma.eventRegistration.count({ where: { createdAt: { gte: monthAgo }, status: { in: LIVE_REG }, event: eventsWhere } }) : null,
      events ? this.prisma.eventRegistration.count({ where: { createdAt: { gte: twoMonthsAgo, lt: monthAgo }, status: { in: LIVE_REG }, event: eventsWhere } }) : null,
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
      money ? this.prisma.payment.groupBy({ by: ['purpose'], where: { status: 'paid', paidAt: { gte: startOfPersianMonth(now) } }, _sum: { amount: true } }) : null,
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
      members: members ? { approved, approvedRecent, pending, oldestPendingAt: oldestPending?.createdAt ?? null, queue: pendingList } : null,
      registrations: events ? { last30: regs30, previous30: regsPrev } : null,
      income: money ? { events: sum(income!, 'event'), courses: sum(income!, 'course') } : null,
      unreadMessages: unread,
      // capacity counts people (also in team events), so registered does too; teams is shown beside it
      upcoming: upcoming?.map(({ _count, ...e }) => ({ ...e, registered: _count.eventRegistrations, teams: e.isTeamBased ? _count.eventTeams : null })) ?? null,
      chart: days?.filter((d) => d.events || d.courses) ?? null, // only days with something; the panel fills the gaps
      recent,
    };
  }
}

const sum = (rows: { purpose: string; _sum: { amount: bigint | null } }[], purpose: string) => (rows.find((r) => r.purpose === purpose)?._sum.amount ?? 0n).toString();
