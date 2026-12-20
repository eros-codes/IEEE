import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { hasEnglishTitle, pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, conflict, notFound } from '../common/errors';
import { sanitizeBody } from '../common/utils/html';
import { uniqueSlug } from '../common/utils/slug';
import { Prisma } from '../generated/prisma/client';
import { SmsService } from '../notify/sms.service';
import { PrismaService } from '../prisma/prisma.service';
import { albumCards, FIRST_PICTURE, READY } from '../content/gallery.service';
import { LIST_SELECT, shape, visiblePost } from '../content/posts.service';
import { EventAccess } from './event-access.service';
import { AdminEventsQuery, EventDto, EventSpeakersDto, EventSponsorsDto, EventStaffDto, FormFieldsDto, PublicEventsQuery, SetStatusDto } from './events.dto';
import { occupied } from './seats';
import { isOver, isPart, notOverWhere, overWhere, partsOf, seriesOpenFor } from './series';

const LIST = {
  id: true,
  slug: true,
  eventType: true,
  titleFa: true,
  titleEn: true,
  summaryFa: true,
  summaryEn: true,
  level: true,
  coverUrl: true,
  venueFa: true,
  venueEn: true,
  isOnline: true,
  startsAt: true,
  endsAt: true,
  registrationOpensAt: true,
  registrationClosesAt: true,
  capacity: true,
  hasWaitlist: true,
  registrationRequired: true,
  plannedSessions: true,
  seriesOpen: true,
  price: true,
  memberPrice: true,
  tierDiscount: true,
  isTeamBased: true,
  hasCertificate: true,
  isFeatured: true,
  status: true,
} satisfies Prisma.EventSelect;
type Row = Prisma.EventGetPayload<{ select: typeof LIST }>;

/** What the public site may show: published or cancelled, and not archived. */
/** A select/multiselect field's choices: stored as a JSON array of strings (written only by updateFormFields). */
export const optionsOf = (stored: string | null): string[] | null => (stored ? (JSON.parse(stored) as string[]) : null);

export const PUBLIC = { status: { in: ['published', 'cancelled'] }, archivedAt: null } satisfies Prisma.EventWhereInput;

/** What an event has gathered: any of it means the event can't be deleted, only archived. */
export type EventHistory = { registrations: number; certificates: number; submissions: number; scores: number; attendance: number };
const HISTORY_LABEL: Record<keyof EventHistory, string> = {
  registrations: 'ثبت‌نام',
  certificates: 'گواهی',
  submissions: 'اثر ارسالی',
  scores: 'امتیاز مسابقه',
  attendance: 'حضور ثبت‌شده',
};
const fa = (n: number) => n.toLocaleString('fa-IR', { useGrouping: false });
/** "۳ ثبت‌نام، ۱ گواهی" */
export const historyText = (h: EventHistory) =>
  (Object.keys(HISTORY_LABEL) as (keyof EventHistory)[])
    .filter((k) => h[k] > 0)
    .map((k) => `${fa(h[k])} ${HISTORY_LABEL[k]}`)
    .join('، ');

/** Registration state shown on cards and the event page. */
export function regState(
  e: Pick<Row, 'status' | 'startsAt' | 'endsAt' | 'registrationOpensAt' | 'registrationClosesAt' | 'capacity' | 'hasWaitlist' | 'registrationRequired' | 'seriesOpen'>,
  taken: number,
  now = new Date(),
) {
  const closesAt = e.registrationClosesAt ?? e.startsAt;
  const seatsLeft = e.capacity === null ? null : Math.max(0, e.capacity - taken);
  let state: 'cancelled' | 'ended' | 'walk_in' | 'not_open' | 'closed' | 'full' | 'waitlist' | 'open' = 'open';
  if (e.status === 'cancelled') state = 'cancelled';
  else if (isOver(e, now)) state = 'ended';
  else if (e.registrationRequired === false)
    state = 'walk_in'; // open entry; only an explicit false counts, so a row read without the column never turns into open entry
  else if (e.registrationOpensAt && e.registrationOpensAt > now) state = 'not_open';
  else if (closesAt <= now) state = 'closed';
  else if (seatsLeft === 0) state = e.hasWaitlist ? 'waitlist' : 'full';
  return { state, seatsLeft, closesAt };
}

@Injectable()
export class EventsService {
  constructor(
    private prisma: PrismaService,
    private access: EventAccess,
    private audit: AuditService,
    private sms: SmsService,
  ) {}

  // ───────── public ─────────
  async listPublic(q: PublicEventsQuery) {
    const now = new Date();
    const when = q.when ?? 'upcoming';
    // upcoming = not over yet (includes ongoing); ongoing = started and not over. A series waiting for the dates of
    // its later parts isn't over (see series.ts). A cancelled event is nothing to go to: it's listed with the past
    // ones, whatever its date, and its own page still says it was cancelled.
    const LIVE: Prisma.EventWhereInput = { status: 'published' };
    const phase: Prisma.EventWhereInput =
      when === 'upcoming'
        ? { AND: [LIVE, notOverWhere(now)] }
        : when === 'ongoing'
          ? { AND: [LIVE, { startsAt: { lte: now } }, notOverWhere(now)] }
          : when === 'past'
            ? { OR: [overWhere(now), { status: 'cancelled' }] }
            : {};
    const where: Prisma.EventWhereInput = {
      AND: [
        { ...PUBLIC, eventType: q.type, isFeatured: q.featured, ...hasEnglishTitle(q.lang) },
        phase,
        q.q ? { OR: [{ titleFa: { contains: q.q, mode: 'insensitive' } }, { titleEn: { contains: q.q, mode: 'insensitive' } }] } : {},
      ],
    };
    let rows: Row[];
    let total: number;
    if (when === 'upcoming' || when === 'ongoing') {
      // soonest next part first; a series with no date for its next part goes last. Lists of events that aren't
      // over are short, so they're ordered here rather than in SQL.
      const all = await this.prisma.event.findMany({ where, select: LIST, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }] });
      const parts = await partsOf(this.prisma, all, now);
      const key = (r: Row) => parts.get(r.id)?.nextSessionAt?.getTime() ?? Infinity;
      all.sort((a, b) => key(a) - key(b));
      const { skip, take } = pageArgs(q);
      rows = all.slice(skip, skip + take);
      total = all.length;
    } else {
      [rows, total] = await Promise.all([
        this.prisma.event.findMany({ where, select: LIST, orderBy: { startsAt: when === 'past' ? 'desc' : 'asc' }, ...pageArgs(q) }),
        this.prisma.event.count({ where }),
      ]);
    }
    const [taken, parts] = await Promise.all([
      occupied(
        this.prisma,
        rows.map((r) => r.id),
      ),
      partsOf(this.prisma, rows, now),
    ]);
    return paged(
      rows.map((r) => ({ ...r, ...parts.get(r.id)!, registration: regState(r, taken.get(r.id) ?? 0, now) })),
      total,
      q,
    );
  }

  async getPublic(slug: string, viewer?: AuthUser) {
    const e = await this.prisma.event.findFirst({
      where: { slug, ...PUBLIC },
      select: {
        ...LIST,
        outcomesFa: true,
        outcomesEn: true,
        descriptionFa: true,
        descriptionEn: true,
        onlineLink: true,
        submissionsCloseAt: true,
        minTeamSize: true,
        maxTeamSize: true,
        certificateMinAttendance: true,
        eventSessions: {
          orderBy: [{ startsAt: 'asc' }, { sortOrder: 'asc' }],
          select: { id: true, titleFa: true, titleEn: true, sessionType: true, startsAt: true, endsAt: true, venueFa: true, venueEn: true, onlineLink: true },
        },
        eventSpeakers: {
          orderBy: { sortOrder: 'asc' },
          select: { role: true, sessionId: true, speaker: { select: { id: true, fullNameFa: true, fullNameEn: true, headlineFa: true, headlineEn: true, photoUrl: true } } },
        },
        eventSponsors: { select: { tier: true, sponsor: { select: { id: true, nameFa: true, nameEn: true, logoUrl: true, website: true } } } },
        eventFormFields: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true, labelFa: true, labelEn: true, fieldType: true, options: true, isRequired: true } },
      },
    });
    if (!e) throw notFound('event_not_found', 'رویداد پیدا نشد');
    const [taken, parts] = await Promise.all([occupied(this.prisma, [e.id]).then((m) => m.get(e.id) ?? 0), partsOf(this.prisma, [e]).then((m) => m.get(e.id)!)]);
    const mine = viewer
      ? await this.prisma.eventRegistration.findUnique({
          where: { eventId_userId: { eventId: e.id, userId: viewer.id } },
          select: { id: true, status: true, holdExpiresAt: true, amount: true, teamId: true },
        })
      : null;
    const confirmed = mine?.status === 'confirmed';
    const { onlineLink, eventSessions, eventFormFields, eventSpeakers, eventSponsors, ...rest } = e;
    const { posts, albums } = await this.reports(e.id);
    return {
      ...rest,
      ...parts,
      onlineLink: confirmed ? onlineLink : null,
      sessions: eventSessions.map((s) => ({ ...s, onlineLink: confirmed ? s.onlineLink : null })),
      speakers: eventSpeakers.map((s) => ({ ...s.speaker, role: s.role, sessionId: s.sessionId })),
      sponsors: eventSponsors.map((s) => ({ ...s.sponsor, tier: s.tier })),
      formFields: eventFormFields.map((f) => ({ ...f, options: optionsOf(f.options) })),
      registration: regState(e, taken),
      myRegistration: mine && mine.status !== 'cancelled' ? mine : null,
      posts,
      albums,
    };
  }

  /** What was published about an event afterwards: news posts that name it, and its photo albums. */
  private async reports(eventId: bigint) {
    const [posts, albums] = await Promise.all([
      this.prisma.post.findMany({
        where: { AND: [visiblePost(), { relatedEventId: eventId }] },
        select: LIST_SELECT,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        take: 12,
      }),
      this.prisma.galleryAlbum.findMany({
        where: { eventId, status: 'published', galleryPhotos: { some: READY } },
        orderBy: [{ takenAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
        take: 12,
        select: {
          id: true,
          slug: true,
          titleFa: true,
          titleEn: true,
          coverUrl: true,
          takenAt: true,
          galleryPhotos: FIRST_PICTURE,
        },
      }),
    ]);
    return { posts: posts.map(shape), albums: await albumCards(this.prisma, albums) };
  }

  // ───────── admin ─────────
  async listAdmin(u: AuthUser, q: AdminEventsQuery) {
    const where: Prisma.EventWhereInput = {
      AND: [
        this.access.manageableWhere(u),
        { status: q.status, eventType: q.type, archivedAt: q.archived ? { not: null } : null },
        q.q ? { titleFa: { contains: q.q, mode: 'insensitive' } } : {},
      ],
    };
    const [rows, total] = await Promise.all([
      this.prisma.event.findMany({ where, select: { ...LIST, createdAt: true, archivedAt: true }, orderBy: { startsAt: 'desc' }, ...pageArgs(q) }),
      this.prisma.event.count({ where }),
    ]);
    const ids = rows.map((r) => r.id);
    const counts = await this.prisma.eventRegistration.groupBy({ by: ['eventId', 'status'], where: { eventId: { in: ids } }, _count: { _all: true } });
    return paged(
      rows.map((r) => ({ ...r, registrations: Object.fromEntries(counts.filter((c) => c.eventId === r.id).map((c) => [c.status, c._count._all])) })),
      total,
      q,
    );
  }

  async getAdmin(u: AuthUser, id: bigint) {
    await this.access.assertManage(u, id);
    const e = await this.prisma.event.findUniqueOrThrow({
      where: { id },
      include: {
        eventSessions: { orderBy: [{ startsAt: 'asc' }, { sortOrder: 'asc' }], include: { _count: { select: { sessionAttendances: true } } } },
        eventSpeakers: { orderBy: { sortOrder: 'asc' }, include: { speaker: { select: { id: true, fullNameFa: true, photoUrl: true } } } },
        eventStaffs: { include: { user: { select: { id: true, firstNameFa: true, lastNameFa: true, phone: true } } } },
        eventSponsors: { include: { sponsor: { select: { id: true, nameFa: true, logoUrl: true } } } },
        eventFormFields: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], include: { _count: { select: { registrationAnswers: true } } } },
      },
    });
    const [taken, counts, history] = await Promise.all([
      occupied(this.prisma, [id]).then((m) => m.get(id) ?? 0),
      this.prisma.eventRegistration.groupBy({ by: ['status'], where: { eventId: id }, _count: { _all: true } }),
      this.history(id),
    ]);
    return {
      ...e,
      eventFormFields: e.eventFormFields.map((f) => ({ ...f, options: optionsOf(f.options) })),
      registration: regState(e, taken),
      registrations: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Record<string, number>,
      history,
      // the panel's two ways out: delete (nothing gathered yet) or archive (over, cancelled or never published)
      deletable: !historyText(history),
      archivable: e.status !== 'published' || isOver(e),
    };
  }

  private async history(id: bigint, db: Prisma.TransactionClient = this.prisma): Promise<EventHistory> {
    const [registrations, certificates, submissions, scores, attendance] = await Promise.all([
      db.eventRegistration.count({ where: { eventId: id } }),
      db.certificate.count({ where: { eventId: id } }),
      db.eventSubmission.count({ where: { eventId: id } }),
      db.competitionScore.count({ where: { eventId: id } }),
      db.sessionAttendance.count({ where: { session: { eventId: id } } }),
    ]);
    return { registrations, certificates, submissions, scores, attendance };
  }

  /**
   * Deletes an event that has gathered nothing (made by mistake, a test, cancelled before anyone signed up): its
   * sessions, form, speakers, sponsors, staff and its own discount codes go with it. News posts and albums about it
   * stay, unlinked. Anything with history (registrations, payments, certificates…) can only be archived.
   */
  async remove(u: AuthUser, id: bigint) {
    await this.access.assertManage(u, id);
    const e = await this.prisma.event.findUniqueOrThrow({ where: { id }, select: { slug: true, titleFa: true } });
    await this.prisma.$transaction(async (tx) => {
      // checked under the lock registrations take (registrations.service), so none can slip in between; the
      // foreign keys would refuse the delete anyway
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(1, ${Number(id)}::int)`;
      const h = await this.history(id, tx);
      const why = historyText(h);
      if (why) throw conflict('event_has_history', `این رویداد ${why} دارد و حذف نمی‌شود؛ می‌توانید بایگانی‌اش کنید`, h);
      await tx.eventSpeaker.deleteMany({ where: { eventId: id } });
      await tx.eventSponsor.deleteMany({ where: { eventId: id } });
      await tx.eventStaff.deleteMany({ where: { eventId: id } });
      await tx.eventFormField.deleteMany({ where: { eventId: id } });
      await tx.eventTeam.deleteMany({ where: { eventId: id } }); // teams come with registrations; none here
      await tx.eventSession.deleteMany({ where: { eventId: id } });
      await tx.discountCode.deleteMany({ where: { eventId: id } }); // a code used here would have a registration
      await tx.post.updateMany({ where: { relatedEventId: id }, data: { relatedEventId: null } });
      await tx.galleryAlbum.updateMany({ where: { eventId: id }, data: { eventId: null } });
      await tx.event.delete({ where: { id } });
      await this.audit.log({ actorId: u.id, action: 'event.delete', entityType: 'events', entityId: id, details: { slug: e.slug, titleFa: e.titleFa } }, tx);
    });
    return { ok: true };
  }

  /** Archiving hides an event from the site and the panel's list and keeps everything it gathered. */
  async setArchived(u: AuthUser, id: bigint, archived: boolean) {
    await this.access.assertManage(u, id);
    const e = await this.prisma.event.findUniqueOrThrow({ where: { id }, select: { status: true, endsAt: true, seriesOpen: true, archivedAt: true } });
    if (archived && e.status === 'published' && !isOver(e)) throw badRequest('event_live', 'رویدادی که هنوز تمام نشده بایگانی نمی‌شود؛ اگر برگزار نمی‌شود اول لغوش کنید');
    if (archived === !!e.archivedAt) return { ok: true };
    await this.prisma.event.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
    await this.audit.log({ actorId: u.id, action: archived ? 'event.archive' : 'event.unarchive', entityType: 'events', entityId: id });
    return { ok: true };
  }

  private check(d: EventDto) {
    if (!d.sessions.length) throw badRequest('no_sessions', 'حداقل یک جلسه لازم است');
    for (const s of d.sessions) if (s.endsAt <= s.startsAt) throw badRequest('session_time', 'پایان جلسه باید بعد از شروعش باشد');
    if (d.plannedSessions != null && d.sessions.filter(isPart).length > d.plannedSessions) throw badRequest('planned_sessions', 'تعداد قسمت‌های سری از جلسه‌های ثبت‌شده کمتر است');
    const price = d.price ?? 0n;
    if (d.memberPrice !== undefined && d.memberPrice !== null && d.memberPrice > price) throw badRequest('member_price', 'قیمت اعضا نباید از قیمت عادی بیشتر باشد');
    if (d.isTeamBased && (!d.minTeamSize || !d.maxTeamSize || d.maxTeamSize < d.minTeamSize)) throw badRequest('team_size', 'حداقل و حداکثر اعضای تیم را درست وارد کنید');
    if (d.isOnline && !d.onlineLink && !d.sessions.some((s) => s.onlineLink)) throw badRequest('online_link', 'برای رویداد آنلاین لینک لازم است');
    if (d.registrationOpensAt && d.registrationClosesAt && d.registrationClosesAt <= d.registrationOpensAt) throw badRequest('reg_window', 'پایان ثبت‌نام باید بعد از شروعش باشد');
  }

  private eventData(d: EventDto) {
    const starts = new Date(Math.min(...d.sessions.map((s) => s.startsAt.getTime())));
    const ends = new Date(Math.max(...d.sessions.map((s) => s.endsAt.getTime())));
    return {
      eventType: d.eventType,
      titleFa: d.titleFa,
      titleEn: d.titleEn ?? null,
      summaryFa: d.summaryFa ?? null,
      summaryEn: d.summaryEn ?? null,
      level: d.level ?? null,
      outcomesFa: d.outcomesFa ?? null,
      outcomesEn: d.outcomesEn ?? null,
      descriptionFa: d.descriptionFa ? sanitizeBody(d.descriptionFa) : null,
      descriptionEn: d.descriptionEn ? sanitizeBody(d.descriptionEn) : null,
      coverUrl: d.coverUrl ?? null,
      venueFa: d.venueFa ?? null,
      venueEn: d.venueEn ?? null,
      isOnline: d.isOnline ?? false,
      onlineLink: d.onlineLink ?? null,
      startsAt: starts,
      endsAt: ends,
      registrationOpensAt: d.registrationOpensAt ?? null,
      registrationClosesAt: d.registrationClosesAt ?? null,
      submissionsCloseAt: d.submissionsCloseAt ?? null,
      capacity: d.capacity ?? null,
      hasWaitlist: d.hasWaitlist ?? false,
      registrationRequired: d.registrationRequired ?? true,
      plannedSessions: d.plannedSessions ?? null,
      seriesOpen: seriesOpenFor(d.plannedSessions, d.sessions),
      price: d.price ?? 0n,
      memberPrice: d.memberPrice ?? null,
      tierDiscount: d.tierDiscount ?? true,
      isTeamBased: d.isTeamBased ?? false,
      minTeamSize: d.isTeamBased ? d.minTeamSize! : null,
      maxTeamSize: d.isTeamBased ? d.maxTeamSize! : null,
      hasCertificate: d.hasCertificate ?? false,
      certificateMinAttendance: d.certificateMinAttendance ?? null,
      isFeatured: d.isFeatured ?? false,
    };
  }

  private sessionData(s: EventDto['sessions'][number], i: number) {
    return {
      titleFa: s.titleFa ?? null,
      titleEn: s.titleEn ?? null,
      sessionType: s.sessionType ?? 'session',
      startsAt: s.startsAt,
      endsAt: s.endsAt,
      venueFa: s.venueFa ?? null,
      venueEn: s.venueEn ?? null,
      onlineLink: s.onlineLink ?? null,
      sortOrder: i,
    };
  }

  /** events.manage_own creators become the event's manager. */
  async create(u: AuthUser, d: EventDto) {
    this.check(d);
    const slug = d.slug ?? (await uniqueSlug(d.titleEn || d.titleFa, async (s) => !!(await this.prisma.event.findUnique({ where: { slug: s } })), 'event'));
    if (d.slug && (await this.prisma.event.findUnique({ where: { slug } }))) throw badRequest('slug_taken', 'این نامک قبلاً استفاده شده است');
    const e = await this.prisma.event.create({
      data: {
        ...this.eventData(d),
        slug,
        createdBy: u.id,
        eventSessions: { create: d.sessions.map((s, i) => this.sessionData(s, i)) },
        eventStaffs: { create: [{ userId: u.id, staffRole: 'manager' }] },
      },
    });
    await this.audit.log({ actorId: u.id, action: 'event.create', entityType: 'events', entityId: e.id });
    return this.getAdmin(u, e.id);
  }

  /** Full form. Sessions with an id are updated, new ones created, missing ones deleted (unless someone checked in). */
  async update(u: AuthUser, id: bigint, d: EventDto) {
    await this.access.assertManage(u, id);
    this.check(d);
    const cur = await this.prisma.event.findUniqueOrThrow({ where: { id }, include: { eventSessions: { include: { _count: { select: { sessionAttendances: true } } } } } });
    if (d.slug && d.slug !== cur.slug && (await this.prisma.event.findUnique({ where: { slug: d.slug } }))) throw badRequest('slug_taken', 'این نامک قبلاً استفاده شده است');
    const keep = new Set(d.sessions.filter((s) => s.id).map((s) => s.id!.toString()));
    for (const s of d.sessions) if (s.id && !cur.eventSessions.some((c) => c.id === s.id)) throw badRequest('bad_session', 'جلسه متعلق به این رویداد نیست');
    const drop = cur.eventSessions.filter((c) => !keep.has(c.id.toString()));
    if (drop.some((c) => c._count.sessionAttendances > 0)) throw badRequest('session_has_attendance', 'جلسه‌ای که حضور و غیاب دارد حذف نمی‌شود');
    if (cur.isTeamBased !== (d.isTeamBased ?? false) && (await this.prisma.eventRegistration.count({ where: { eventId: id } })))
      throw badRequest('has_registrations', 'پس از آغاز ثبت‌نام، تیمی بودن رویداد قابل تغییر نیست');
    await this.prisma.$transaction(async (tx) => {
      await tx.eventSpeaker.updateMany({ where: { sessionId: { in: drop.map((s) => s.id) } }, data: { sessionId: null } });
      await tx.eventSession.deleteMany({ where: { id: { in: drop.map((s) => s.id) } } });
      for (const [i, s] of d.sessions.entries()) {
        if (s.id) await tx.eventSession.update({ where: { id: s.id }, data: this.sessionData(s, i) });
        else await tx.eventSession.create({ data: { ...this.sessionData(s, i), eventId: id } });
      }
      await tx.event.update({ where: { id }, data: { ...this.eventData(d), slug: d.slug ?? cur.slug, updatedAt: new Date() } });
    });
    await this.audit.log({ actorId: u.id, action: 'event.update', entityType: 'events', entityId: id });
    return this.getAdmin(u, id);
  }

  /** Publishing, back to draft, or cancelling (SMS to everyone registered). */
  async setStatus(u: AuthUser, id: bigint, d: SetStatusDto) {
    await this.access.assertManage(u, id);
    const cur = await this.prisma.event.findUniqueOrThrow({ where: { id } });
    if (cur.status === d.status) return { ok: true };
    if (cur.status === 'cancelled') throw badRequest('event_cancelled', 'رویداد لغوشده دوباره فعال نمی‌شود؛ رویداد جدید بسازید');
    if (d.status === 'draft' && (await this.prisma.eventRegistration.count({ where: { eventId: id, status: { not: 'cancelled' } } })))
      throw badRequest('has_registrations', 'رویداد ثبت‌نامی دارد؛ به پیش‌نویس برنمی‌گردد');
    // under the registration lock: a registration that started before this can't land after it on a cancelled event
    const phones = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(1, ${Number(id)}::int)`;
      await tx.event.update({ where: { id }, data: { status: d.status, updatedAt: new Date() } });
      if (d.status !== 'cancelled') return [];
      const regs = await tx.eventRegistration.findMany({ where: { eventId: id, status: { not: 'cancelled' } }, select: { user: { select: { phone: true } } } });
      // paid registrations stay confirmed until finance refunds them (refund cancels the seat); unpaid holds give
      // their discount use back
      const holds = await tx.eventRegistration.findMany({ where: { eventId: id, status: 'pending_payment', discountCodeId: { not: null } }, select: { discountCodeId: true } });
      for (const h of holds) await tx.$executeRaw`UPDATE discount_codes SET used_count = GREATEST(used_count - 1, 0) WHERE id = ${h.discountCodeId}`;
      await tx.eventRegistration.updateMany({
        where: { eventId: id, status: { in: ['waitlisted', 'pending_payment'] } },
        data: { status: 'cancelled', cancelledAt: new Date(), holdExpiresAt: null },
      });
      return regs.map((r) => r.user.phone);
    });
    if (d.status === 'cancelled') {
      const text = d.message ?? `رویداد «${cur.titleFa}» لغو شد. ${cur.price > 0n ? 'برای بازگشت وجه با ما در تماس باشید.' : ''}`;
      // one by one would keep the organizer waiting for hundreds of SMS: with Redis these are only queued
      for (const phone of phones) await this.sms.notify(phone, text);
    }
    await this.audit.log({ actorId: u.id, action: `event.${d.status}`, entityType: 'events', entityId: id });
    return { ok: true };
  }

  async setSpeakers(u: AuthUser, id: bigint, d: EventSpeakersDto) {
    await this.access.assertManage(u, id);
    const sessions = new Set((await this.prisma.eventSession.findMany({ where: { eventId: id }, select: { id: true } })).map((s) => s.id.toString()));
    for (const it of d.items) if (it.sessionId && !sessions.has(it.sessionId.toString())) throw badRequest('bad_session', 'جلسه متعلق به این رویداد نیست');
    const keys = new Set<string>();
    for (const it of d.items) {
      const k = `${it.speakerId}:${it.role ?? 'speaker'}`;
      if (keys.has(k)) throw badRequest('duplicate_speaker', 'یک سخنران با یک نقش دو بار آمده');
      keys.add(k);
    }
    await this.prisma.$transaction([
      this.prisma.eventSpeaker.deleteMany({ where: { eventId: id } }),
      this.prisma.eventSpeaker.createMany({
        data: d.items.map((it, i) => ({ eventId: id, speakerId: it.speakerId, role: it.role ?? 'speaker', sessionId: it.sessionId ?? null, sortOrder: i })),
      }),
    ]);
    return { ok: true };
  }

  async setStaff(u: AuthUser, id: bigint, d: EventStaffDto) {
    await this.access.assertManage(u, id);
    const ids = [...new Set(d.items.map((i) => i.userId.toString()))];
    if (ids.length !== d.items.length) throw badRequest('duplicate_staff', 'یک نفر دو بار آمده');
    if ((await this.prisma.user.count({ where: { id: { in: ids.map(BigInt) } } })) !== ids.length) throw badRequest('unknown_user', 'کاربر پیدا نشد');
    await this.prisma.$transaction([
      this.prisma.eventStaff.deleteMany({ where: { eventId: id } }),
      this.prisma.eventStaff.createMany({ data: d.items.map((i) => ({ eventId: id, userId: i.userId, staffRole: i.staffRole })) }),
    ]);
    await this.audit.log({ actorId: u.id, action: 'event.staff', entityType: 'event_staff', entityId: id, details: { staff: d.items.map((i) => `${i.userId}:${i.staffRole}`) } });
    return { ok: true };
  }

  async setSponsors(u: AuthUser, id: bigint, d: EventSponsorsDto) {
    await this.access.assertManage(u, id);
    await this.prisma.$transaction([
      this.prisma.eventSponsor.deleteMany({ where: { eventId: id } }),
      this.prisma.eventSponsor.createMany({ data: d.items.map((i) => ({ eventId: id, sponsorId: i.sponsorId, tier: i.tier ?? null })) }),
    ]);
    return { ok: true };
  }

  /** Fields with an id are updated; removed fields that already have answers are refused. */
  async setFormFields(u: AuthUser, id: bigint, d: FormFieldsDto) {
    await this.access.assertManage(u, id);
    const cur = await this.prisma.eventFormField.findMany({ where: { eventId: id }, include: { _count: { select: { registrationAnswers: true } } } });
    for (const f of d.items) {
      if (f.id && !cur.some((c) => c.id === f.id)) throw badRequest('bad_field', 'فیلد متعلق به این رویداد نیست');
      if ((f.fieldType === 'select' || f.fieldType === 'multiselect') && !f.options?.length) throw badRequest('field_options', `گزینه‌های «${f.labelFa}» را وارد کنید`);
    }
    const keep = new Set(d.items.filter((f) => f.id).map((f) => f.id!.toString()));
    const drop = cur.filter((c) => !keep.has(c.id.toString()));
    if (drop.some((c) => c._count.registrationAnswers)) throw badRequest('field_has_answers', 'فیلدی که پاسخ دارد حذف نمی‌شود');
    await this.prisma.$transaction(async (tx) => {
      await tx.eventFormField.deleteMany({ where: { id: { in: drop.map((c) => c.id) } } });
      for (const [i, f] of d.items.entries()) {
        const data = {
          labelFa: f.labelFa,
          labelEn: f.labelEn ?? null,
          fieldType: f.fieldType,
          options: f.options?.length ? JSON.stringify(f.options) : null,
          isRequired: f.isRequired ?? false,
          sortOrder: i,
        };
        if (f.id) await tx.eventFormField.update({ where: { id: f.id }, data });
        else await tx.eventFormField.create({ data: { ...data, eventId: id } });
      }
    });
    return { ok: true };
  }
}
