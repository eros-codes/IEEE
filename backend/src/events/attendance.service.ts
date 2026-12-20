import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { badRequest, forbidden, notFound } from '../common/errors';
import { tehranToday } from '../common/utils/date';
import { PrismaService } from '../prisma/prisma.service';
import { CertificatesService } from './certificates.service';
import { EventAccess } from './event-access.service';
import type { AttendanceMarkDto, CheckinDto } from './events.dto';
import { isOver } from './series';

/** Check-in at the door (ticket QR), the attendance sheet, and marking people present by hand. */
@Injectable()
export class AttendanceService {
  constructor(
    private prisma: PrismaService,
    private access: EventAccess,
    private audit: AuditService,
    private certs: CertificatesService,
  ) {}

  /** Events running today that this person can check people in for. */
  async today(u: AuthUser) {
    const from = new Date(Date.now() - 12 * 3_600_000);
    const to = new Date(Date.now() + 12 * 3_600_000);
    const events = await this.prisma.event.findMany({
      where: { status: 'published', archivedAt: null, startsAt: { lte: to }, endsAt: { gte: from } },
      select: {
        id: true,
        slug: true,
        titleFa: true,
        eventSessions: { orderBy: { startsAt: 'asc' }, select: { id: true, titleFa: true, startsAt: true, endsAt: true, sessionType: true } },
      },
    });
    const mine = [];
    for (const e of events) if (await this.access.canCheckin(u, e.id)) mine.push(e);
    return mine;
  }

  /** Scan a ticket. Without sessionId: the session running now (from an hour before it starts), else the next one today. */
  async checkin(u: AuthUser, d: CheckinDto) {
    const reg = await this.prisma.eventRegistration.findUnique({
      where: { checkinCode: d.code.trim().toUpperCase() },
      include: { user: { select: { firstNameFa: true, lastNameFa: true, avatarUrl: true } }, event: { select: { id: true, titleFa: true } }, team: { select: { name: true } } },
    });
    if (!reg) throw notFound('ticket_not_found', 'بلیت پیدا نشد');
    if (!(await this.access.canCheckin(u, reg.eventId))) throw forbidden('not_event_staff', 'شما کادر این رویداد نیستید');
    if (reg.status !== 'confirmed') throw badRequest('ticket_invalid', 'این ثبت‌نام قطعی نیست');
    const sessions = await this.prisma.eventSession.findMany({ where: { eventId: reg.eventId, sessionType: { not: 'break' } }, orderBy: { startsAt: 'asc' } });
    const now = Date.now();
    const today = +tehranToday(new Date(now)); // "today" at the door is Tehran's day, not the server's
    const session = d.sessionId
      ? sessions.find((s) => s.id === d.sessionId)
      : (sessions.find((s) => s.startsAt.getTime() - 3_600_000 <= now && now <= s.endsAt.getTime()) ??
        sessions.find((s) => s.startsAt.getTime() > now && +tehranToday(s.startsAt) === today));
    if (!session)
      throw badRequest(d.sessionId ? 'bad_session' : 'no_session_now', d.sessionId ? 'جلسه متعلق به این رویداد نیست' : 'اکنون جلسه‌ای برای ورود نیست؛ جلسه را انتخاب کنید');
    // the same ticket read twice at once (two doors, a camera reading twice) is one check-in, not an error
    const made = await this.prisma.sessionAttendance.createMany({ data: [{ sessionId: session.id, registrationId: reg.id, checkedInBy: u.id }], skipDuplicates: true });
    const row = await this.prisma.sessionAttendance.findUniqueOrThrow({
      where: { sessionId_registrationId: { sessionId: session.id, registrationId: reg.id } },
      select: { checkedInAt: true },
    });
    return {
      alreadyCheckedIn: made.count === 0,
      checkedInAt: row.checkedInAt,
      attendee: { ...reg.user, team: reg.team?.name ?? null },
      event: reg.event,
      session: { id: session.id, titleFa: session.titleFa, startsAt: session.startsAt },
    };
  }

  /** Sessions with head counts, and one row per confirmed registrant: where they were checked in and whether they've earned the certificate. */
  async sheet(u: AuthUser, eventId: bigint) {
    await this.access.assertManage(u, eventId);
    const [sessions, regs, cert] = await Promise.all([
      this.prisma.eventSession.findMany({
        where: { eventId },
        orderBy: [{ startsAt: 'asc' }, { sortOrder: 'asc' }],
        select: { id: true, titleFa: true, startsAt: true, endsAt: true, sessionType: true, _count: { select: { sessionAttendances: true } } },
      }),
      this.prisma.eventRegistration.findMany({
        where: { eventId, status: 'confirmed' },
        orderBy: [{ user: { lastNameFa: 'asc' } }, { id: 'asc' }],
        select: {
          id: true,
          checkinCode: true,
          user: { select: { id: true, firstNameFa: true, lastNameFa: true, avatarUrl: true, phone: true } },
          team: { select: { name: true } },
          sessionAttendances: { select: { sessionId: true } },
        },
      }),
      this.certs.eligibility(eventId),
    ]);
    const elig = new Map(cert.rows.map((r) => [r.registrationId.toString(), r]));
    return {
      confirmed: regs.length,
      hasCertificate: cert.event.hasCertificate,
      minAttendance: cert.event.certificateMinAttendance,
      ended: isOver(cert.event),
      sessions: sessions.map(({ _count, ...s }) => ({ ...s, present: _count.sessionAttendances })),
      people: regs.map((r) => {
        const e = elig.get(r.id.toString());
        return {
          registrationId: r.id,
          checkinCode: r.checkinCode,
          user: r.user,
          team: r.team?.name ?? null,
          sessionIds: r.sessionAttendances.map((a) => a.sessionId),
          percent: e?.percent ?? 0,
          eligible: e?.eligible ?? false,
          certificateCode: e?.certificateCode ?? null,
        };
      }),
    };
  }

  /** Mark someone present (or take it back) by hand: a forgotten ticket, a scan in the wrong session. */
  async mark(u: AuthUser, eventId: bigint, d: AttendanceMarkDto) {
    await this.access.assertManage(u, eventId);
    const [reg, session] = await Promise.all([
      this.prisma.eventRegistration.findFirst({ where: { id: d.registrationId, eventId }, select: { id: true, status: true } }),
      this.prisma.eventSession.findFirst({ where: { id: d.sessionId, eventId }, select: { id: true } }),
    ]);
    if (!reg || !session) throw badRequest('bad_entrant', 'ثبت‌نام یا جلسه متعلق به این رویداد نیست');
    const where = { sessionId_registrationId: { sessionId: d.sessionId, registrationId: d.registrationId } };
    if (d.present) {
      if (reg.status !== 'confirmed') throw badRequest('ticket_invalid', 'این ثبت‌نام قطعی نیست');
      await this.prisma.sessionAttendance.upsert({ where, create: { sessionId: d.sessionId, registrationId: d.registrationId, checkedInBy: u.id }, update: {} });
    } else {
      await this.prisma.sessionAttendance.deleteMany({ where: { sessionId: d.sessionId, registrationId: d.registrationId } });
    }
    await this.audit.log({
      actorId: u.id,
      action: d.present ? 'attendance.mark' : 'attendance.unmark',
      entityType: 'event_registrations',
      entityId: d.registrationId,
      details: { sessionId: d.sessionId.toString() },
    });
    return { ok: true };
  }
}
