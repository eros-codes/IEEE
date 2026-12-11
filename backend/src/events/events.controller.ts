import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiParam, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { diskStorage } from 'multer';
import { tmpdir } from 'node:os';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequireAnyPermission, RequirePermission } from '../common/decorators/auth.decorators';
import { PageQuery, pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { normalizeIranMobile, toLatinDigits } from '../common/validators/iran';
import { Prisma } from '../generated/prisma/client';
import { SmsService } from '../notify/sms.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProtectedFiles } from '../storage/protected-files';
import { UPLOAD_KINDS, uploadLimits } from '../storage/storage.service';
import { unlink } from 'node:fs/promises';
import { CertificatesService } from './certificates.service';
import { EventAccess } from './event-access.service';
import {
  AdminEventsQuery, AdminRegistrationsQuery, AdminRegistrationStatusDto, AttendanceMarkDto, CheckinDto, DiscountDto, EventDto, EventSpeakersDto, EventSponsorsDto, EventStaffDto,
  FindUserQuery, FormFieldsDto, LegacyCertificateDto, CertificatesQuery, IssueOneDto, PublicEventsQuery, QuoteDto, RegisterDto, ReviewSubmissionDto, RevokeDto, ScoresDto, SetStatusDto, SubmissionDto,
} from './events.dto';
import { EventsService } from './events.service';
import { RegistrationsService } from './registrations.service';

// ───────────────────────── leaderboard ─────────────────────────
async function leaderboard(prisma: PrismaService, eventId: bigint, round?: number) {
  const scores = await prisma.competitionScore.findMany({
    where: { eventId, roundNo: round },
    include: { team: { select: { id: true, name: true } }, registration: { select: { id: true, user: { select: { firstNameFa: true, lastNameFa: true } } } } },
  });
  const rows = new Map<string, { key: string; teamId: bigint | null; registrationId: bigint | null; name: string; total: number; bestTimeMs: number | null; rounds: Record<number, number>; disqualified: boolean }>();
  for (const s of scores) {
    const key = s.teamId ? `t${s.teamId}` : `r${s.registrationId}`;
    const name = s.team?.name ?? `${s.registration?.user.firstNameFa} ${s.registration?.user.lastNameFa}`;
    const r = rows.get(key) ?? { key, teamId: s.teamId, registrationId: s.registrationId, name, total: 0, bestTimeMs: null, rounds: {}, disqualified: false };
    r.total += s.score;
    r.rounds[s.roundNo] = s.score;
    if (s.bestTimeMs !== null) r.bestTimeMs = r.bestTimeMs === null ? s.bestTimeMs : Math.min(r.bestTimeMs, s.bestTimeMs);
    r.disqualified ||= s.isDisqualified;
    rows.set(key, r);
  }
  const sorted = [...rows.values()].sort((a, b) => Number(a.disqualified) - Number(b.disqualified) || b.total - a.total || (a.bestTimeMs ?? Infinity) - (b.bestTimeMs ?? Infinity));
  let rank = 0;
  return sorted.map((r, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.total !== r.total || prev.bestTimeMs !== r.bestTimeMs || prev.disqualified !== r.disqualified) rank = i + 1;
    return { rank: r.disqualified ? null : rank, ...r };
  });
}

// ───────────────────────── public + me ─────────────────────────
@ApiTags('events')
@Controller()
export class EventsController {
  constructor(private events: EventsService, private regs: RegistrationsService, private certs: CertificatesService, private prisma: PrismaService, private files: ProtectedFiles) {}

  @Public() @Get('events') list(@Query() q: PublicEventsQuery) {
    return this.events.listPublic(q);
  }
  /** Logged-in viewers also get myRegistration (and the online link once confirmed). */
  @Public() @Get('events/:slug') one(@Param('slug') slug: string, @CurrentUser() u?: AuthUser) {
    return this.events.getPublic(slug, u);
  }
  @Public() @Get('events/:slug/leaderboard') async board(@Param('slug') slug: string, @Query('round') round?: string) {
    const e = await this.prisma.event.findFirst({ where: { slug, status: 'published' }, select: { id: true } });
    if (!e) throw notFound('event_not_found', 'رویداد پیدا نشد');
    const r = round ? Number(round) : undefined;
    if (r !== undefined && (!Number.isInteger(r) || r < 1)) throw badRequest('bad_round', 'شمارهٔ راند معتبر نیست');
    const rounds = await this.prisma.competitionScore.findMany({ where: { eventId: e.id }, distinct: ['roundNo'], select: { roundNo: true, roundLabelFa: true }, orderBy: { roundNo: 'asc' } });
    return { rounds, rows: await leaderboard(this.prisma, e.id, r) };
  }

  @Post('events/:slug/quote') @HttpCode(200) quote(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: QuoteDto) {
    return this.regs.quote(u, slug, d.discountCode);
  }
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('events/:slug/register') register(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: RegisterDto) {
    return this.regs.register(u, slug, d);
  }

  @Get('me/registrations') myRegs(@CurrentUser() u: AuthUser) {
    return this.regs.listMine(u.id);
  }
  /** Ticket: checkinCode goes into the QR (frontend draws it). */
  @Get('me/registrations/:id') myReg(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.regs.mine(u.id, id);
  }
  @Post('me/registrations/:id/pay') @HttpCode(200) pay(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.regs.pay(u, id);
  }
  @Delete('me/registrations/:id') cancel(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.regs.cancel(u, id);
  }
  @Get('me/registrations/:id/team') team(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.regs.team(u, id);
  }

  /** Files from ordinary users: `form` (file questions, PDF/JPG/PNG ≤10MB) or `submission` (PDF ≤20MB). */
  @Post('me/uploads/:kind')
  @Throttle({ default: { limit: 20, ttl: 600_000 } })
  @ApiParam({ name: 'kind', enum: ['form', 'submission'] })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { storage: diskStorage({ destination: tmpdir() }), limits: uploadLimits(UPLOAD_KINDS.submission.maxBytes) }))
  async upload(@CurrentUser() u: AuthUser, @Param('kind') kind: string, @UploadedFile() file: Express.Multer.File) {
    if (kind !== 'form' && kind !== 'submission') {
      if (file?.path) await unlink(file.path).catch(() => undefined);
      throw badRequest('bad_kind', 'نوع آپلود نامعتبر است');
    }
    // private: only this user and the event's managers can open it (GET /api/files/…)
    const r = await this.files.upload(kind, file, u.id);
    return { url: r.url, size: r.size, mime: r.mime };
  }

  // submissions (call for posters / abstracts)
  @Post('events/:slug/submissions') async submit(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: SubmissionDto) {
    const e = await this.prisma.event.findFirst({ where: { slug, status: 'published' } });
    if (!e) throw notFound('event_not_found', 'رویداد پیدا نشد');
    if (!e.submissionsCloseAt) throw badRequest('no_call', 'این رویداد فراخوان ندارد');
    if (e.submissionsCloseAt <= new Date()) throw badRequest('call_closed', 'مهلت ارسال تمام شده');
    this.ownFile(u, d.fileUrl);
    if (await this.prisma.eventSubmission.findFirst({ where: { eventId: e.id, userId: u.id, status: { not: 'withdrawn' } } })) throw conflict('already_submitted', 'قبلاً اثری فرستاده‌اید؛ همان را ویرایش کنید');
    return this.prisma.eventSubmission.create({ data: { eventId: e.id, userId: u.id, title: d.title, authors: d.authors ?? null, abstract: d.abstract, fileUrl: d.fileUrl ?? null } });
  }
  private ownFile(u: AuthUser, url?: string | null) {
    if (url && !this.files.ownedBy(url, u.id, 'submission')) throw badRequest('bad_file', 'فایل را از طریق آپلود سایت بفرستید');
  }
  @Get('me/submissions') mySubs(@CurrentUser() u: AuthUser) {
    return this.prisma.eventSubmission.findMany({ where: { userId: u.id }, orderBy: { createdAt: 'desc' }, include: { event: { select: { slug: true, titleFa: true, submissionsCloseAt: true } } } });
  }
  @Patch('me/submissions/:id') async editSub(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: SubmissionDto) {
    const s = await this.prisma.eventSubmission.findFirst({ where: { id, userId: u.id }, include: { event: true } });
    if (!s) throw notFound();
    if (s.status !== 'submitted') throw badRequest('not_editable', 'فقط اثرِ در حال بررسی ویرایش می‌شود');
    if (!s.event.submissionsCloseAt || s.event.submissionsCloseAt <= new Date()) throw badRequest('call_closed', 'مهلت ارسال تمام شده');
    if (d.fileUrl !== s.fileUrl) this.ownFile(u, d.fileUrl); // keeping the file already attached is fine
    return this.prisma.eventSubmission.update({ where: { id }, data: { title: d.title, authors: d.authors ?? null, abstract: d.abstract, fileUrl: d.fileUrl ?? null } });
  }
  @Post('me/submissions/:id/withdraw') @HttpCode(200) async withdraw(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    const r = await this.prisma.eventSubmission.updateMany({ where: { id, userId: u.id, status: { in: ['submitted', 'accepted'] } }, data: { status: 'withdrawn' } });
    if (!r.count) throw notFound();
    return { ok: true };
  }

  // certificates
  @Public() @Get('certificates/:code') verify(@Param('code') code: string) {
    return this.certs.verify(code);
  }
  @Get('me/certificates') myCerts(@CurrentUser() u: AuthUser) {
    return this.certs.mine(u.id);
  }
}

// ───────────────────────── check-in ─────────────────────────
@ApiTags('check-in')
@Controller('checkin')
export class CheckinController {
  constructor(private prisma: PrismaService, private access: EventAccess) {}

  /** Events running today that I can check people in for. */
  @Get('events') async today(@CurrentUser() u: AuthUser) {
    const from = new Date(Date.now() - 12 * 3_600_000);
    const to = new Date(Date.now() + 12 * 3_600_000);
    const events = await this.prisma.event.findMany({ where: { status: 'published', startsAt: { lte: to }, endsAt: { gte: from } }, select: { id: true, slug: true, titleFa: true, eventSessions: { orderBy: { startsAt: 'asc' }, select: { id: true, titleFa: true, startsAt: true, endsAt: true, sessionType: true } } } });
    const mine = [];
    for (const e of events) if (await this.access.canCheckin(u, e.id)) mine.push(e);
    return mine;
  }

  /** Scan a ticket. Without sessionId: the session running now (from an hour before it starts), else the next one today. */
  @Post() @HttpCode(200) async checkin(@CurrentUser() u: AuthUser, @Body() d: CheckinDto) {
    const reg = await this.prisma.eventRegistration.findUnique({ where: { checkinCode: d.code.trim().toUpperCase() }, include: { user: { select: { firstNameFa: true, lastNameFa: true, avatarUrl: true } }, event: { select: { id: true, titleFa: true } }, team: { select: { name: true } } } });
    if (!reg) throw notFound('ticket_not_found', 'بلیت پیدا نشد');
    if (!(await this.access.canCheckin(u, reg.eventId))) throw forbidden('not_event_staff', 'شما کادر این رویداد نیستید');
    if (reg.status !== 'confirmed') throw badRequest('ticket_invalid', 'این ثبت‌نام قطعی نیست');
    const sessions = await this.prisma.eventSession.findMany({ where: { eventId: reg.eventId, sessionType: { not: 'break' } }, orderBy: { startsAt: 'asc' } });
    const now = Date.now();
    const session = d.sessionId
      ? sessions.find((s) => s.id === d.sessionId)
      : sessions.find((s) => s.startsAt.getTime() - 3_600_000 <= now && now <= s.endsAt.getTime()) ?? sessions.find((s) => s.startsAt.getTime() > now && s.startsAt.toDateString() === new Date(now).toDateString());
    if (!session) throw badRequest(d.sessionId ? 'bad_session' : 'no_session_now', d.sessionId ? 'جلسه متعلق به این رویداد نیست' : 'الان جلسه‌ای برای ورود نیست؛ جلسه را انتخاب کنید');
    const before = await this.prisma.sessionAttendance.findUnique({ where: { sessionId_registrationId: { sessionId: session.id, registrationId: reg.id } } });
    if (!before) await this.prisma.sessionAttendance.create({ data: { sessionId: session.id, registrationId: reg.id, checkedInBy: u.id } });
    return { alreadyCheckedIn: !!before, checkedInAt: before?.checkedInAt ?? new Date(), attendee: { ...reg.user, team: reg.team?.name ?? null }, event: reg.event, session: { id: session.id, titleFa: session.titleFa, startsAt: session.startsAt } };
  }
}

// ───────────────────────── admin ─────────────────────────
const MANAGERS = ['events.manage', 'events.manage_own'] as const;

@ApiTags('admin · events')
@Controller('admin')
export class AdminEventsController {
  constructor(
    private events: EventsService, private regs: RegistrationsService, private certs: CertificatesService, private access: EventAccess,
    private prisma: PrismaService, private audit: AuditService, private sms: SmsService,
  ) {}

  @RequireAnyPermission(...MANAGERS) @Get('events') list(@CurrentUser() u: AuthUser, @Query() q: AdminEventsQuery) {
    return this.events.listAdmin(u, q);
  }
  @RequireAnyPermission(...MANAGERS) @Post('events') create(@CurrentUser() u: AuthUser, @Body() d: EventDto) {
    return this.events.create(u, d);
  }
  @RequireAnyPermission(...MANAGERS) @Get('events/:id') one(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.events.getAdmin(u, id);
  }
  @RequireAnyPermission(...MANAGERS) @Put('events/:id') update(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: EventDto) {
    return this.events.update(u, id, d);
  }
  @RequireAnyPermission(...MANAGERS) @Post('events/:id/status') @HttpCode(200) status(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: SetStatusDto) {
    return this.events.setStatus(u, id, d);
  }
  @RequireAnyPermission(...MANAGERS) @Put('events/:id/speakers') speakers(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: EventSpeakersDto) {
    return this.events.setSpeakers(u, id, d);
  }
  @RequireAnyPermission(...MANAGERS) @Put('events/:id/staff') staff(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: EventStaffDto) {
    return this.events.setStaff(u, id, d);
  }
  @RequireAnyPermission(...MANAGERS) @Put('events/:id/sponsors') sponsors(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: EventSponsorsDto) {
    return this.events.setSponsors(u, id, d);
  }
  @RequireAnyPermission(...MANAGERS) @Put('events/:id/form-fields') fields(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: FormFieldsDto) {
    return this.events.setFormFields(u, id, d);
  }

  // registrations
  private async regRows(eventId: bigint, q: Partial<AdminRegistrationsQuery>, page?: PageQuery) {
    const where: Prisma.EventRegistrationWhereInput = {
      eventId, status: q.status,
      ...(q.q ? { user: { OR: [{ firstNameFa: { contains: q.q } }, { lastNameFa: { contains: q.q } }, { phone: { contains: q.q } }, { email: { contains: q.q, mode: 'insensitive' } }] } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.eventRegistration.findMany({
        where, orderBy: { createdAt: 'asc' }, ...(page ? pageArgs(page) : {}),
        include: {
          user: { select: { id: true, firstNameFa: true, lastNameFa: true, avatarUrl: true, phone: true, email: true, userEducation: { select: { studentId: true, major: { select: { nameFa: true } } } } } },
          team: { select: { id: true, name: true } }, payment: { select: { id: true, status: true, refId: true } }, discountCode: { select: { code: true } },
          registrationAnswers: { select: { fieldId: true, value: true } }, _count: { select: { sessionAttendances: true } },
        },
      }),
      this.prisma.eventRegistration.count({ where }),
    ]);
    return { items, total };
  }

  @RequireAnyPermission(...MANAGERS) @Get('events/:id/registrations') async registrations(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Query() q: AdminRegistrationsQuery) {
    await this.access.assertManage(u, id);
    const { items, total } = await this.regRows(id, q, q);
    const counts = await this.prisma.eventRegistration.groupBy({ by: ['status'], where: { eventId: id }, _count: { _all: true } });
    return { ...paged(items, total, q), counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
  }

  /** Excel-friendly CSV (UTF-8 with BOM) with one column per form question. */
  @RequireAnyPermission(...MANAGERS) @Get('events/:id/registrations.csv') @Header('Content-Type', 'text/csv; charset=utf-8')
  async csv(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Query() q: AdminRegistrationsQuery, @Res() res: Response) {
    await this.access.assertManage(u, id);
    const e = await this.prisma.event.findUniqueOrThrow({ where: { id }, include: { eventFormFields: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } } });
    const { items } = await this.regRows(id, q);
    const cell = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s; // also defuses formula injection
    };
    const head = ['نام', 'نام خانوادگی', 'موبایل', 'ایمیل', 'کد دانشجویی', 'رشته', 'وضعیت', 'مبلغ (ریال)', 'کد تخفیف', 'کد پیگیری', 'تیم', 'جلسات حاضر', 'تاریخ ثبت‌نام', ...e.eventFormFields.map((f) => f.labelFa)];
    const lines = items.map((r) => [
      r.user.firstNameFa, r.user.lastNameFa, r.user.phone, r.user.email, r.user.userEducation?.studentId, r.user.userEducation?.major?.nameFa, r.status, r.amount.toString(), r.discountCode?.code, r.payment?.refId, r.team?.name,
      r._count.sessionAttendances, r.createdAt.toISOString(), ...e.eventFormFields.map((f) => r.registrationAnswers.find((a) => a.fieldId === f.id)?.value),
    ]);
    res.setHeader('Content-Disposition', `attachment; filename="registrations-${e.slug.replace(/[^a-z0-9-]/gi, '') || e.id}.csv"`);
    res.send('﻿' + [head, ...lines].map((l) => l.map(cell).join(',')).join('\r\n'));
  }

  @RequireAnyPermission(...MANAGERS) @Patch('registrations/:id') async regStatus(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: AdminRegistrationStatusDto) {
    const r = await this.prisma.eventRegistration.findUnique({ where: { id }, select: { eventId: true } });
    if (!r) throw notFound();
    await this.access.assertManage(u, r.eventId);
    return this.regs.adminSetStatus(u, id, d.status, d.note);
  }

  /** Sessions with head counts, and one row per confirmed registrant: the sessions they were checked in to and whether they've earned the certificate. */
  @RequireAnyPermission(...MANAGERS) @Get('events/:id/attendance') async attendance(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    await this.access.assertManage(u, id);
    const [sessions, regs, cert] = await Promise.all([
      this.prisma.eventSession.findMany({ where: { eventId: id }, orderBy: [{ startsAt: 'asc' }, { sortOrder: 'asc' }], select: { id: true, titleFa: true, startsAt: true, endsAt: true, sessionType: true, _count: { select: { sessionAttendances: true } } } }),
      this.prisma.eventRegistration.findMany({
        where: { eventId: id, status: 'confirmed' }, orderBy: [{ user: { lastNameFa: 'asc' } }, { id: 'asc' }],
        select: { id: true, checkinCode: true, user: { select: { id: true, firstNameFa: true, lastNameFa: true, avatarUrl: true, phone: true } }, team: { select: { name: true } }, sessionAttendances: { select: { sessionId: true } } },
      }),
      this.certs.eligibility(id),
    ]);
    const elig = new Map(cert.rows.map((r) => [r.registrationId.toString(), r]));
    return {
      confirmed: regs.length,
      hasCertificate: cert.event.hasCertificate, minAttendance: cert.event.certificateMinAttendance, ended: cert.event.endsAt <= new Date(),
      sessions: sessions.map(({ _count, ...s }) => ({ ...s, present: _count.sessionAttendances })),
      people: regs.map((r) => {
        const e = elig.get(r.id.toString());
        return { registrationId: r.id, checkinCode: r.checkinCode, user: r.user, team: r.team?.name ?? null, sessionIds: r.sessionAttendances.map((a) => a.sessionId), percent: e?.percent ?? 0, eligible: e?.eligible ?? false, certificateCode: e?.certificateCode ?? null };
      }),
    };
  }

  /** Mark someone present (or take it back) by hand: a forgotten ticket, a scan in the wrong session. */
  @RequireAnyPermission(...MANAGERS) @Put('events/:id/attendance') async mark(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: AttendanceMarkDto) {
    await this.access.assertManage(u, id);
    const [reg, session] = await Promise.all([
      this.prisma.eventRegistration.findFirst({ where: { id: d.registrationId, eventId: id }, select: { id: true, status: true } }),
      this.prisma.eventSession.findFirst({ where: { id: d.sessionId, eventId: id }, select: { id: true } }),
    ]);
    if (!reg || !session) throw badRequest('bad_entrant', 'ثبت‌نام یا جلسه متعلق به این رویداد نیست');
    const where = { sessionId_registrationId: { sessionId: d.sessionId, registrationId: d.registrationId } };
    if (d.present) {
      if (reg.status !== 'confirmed') throw badRequest('ticket_invalid', 'این ثبت‌نام قطعی نیست');
      await this.prisma.sessionAttendance.upsert({ where, create: { sessionId: d.sessionId, registrationId: d.registrationId, checkedInBy: u.id }, update: {} });
    } else {
      await this.prisma.sessionAttendance.deleteMany({ where: { sessionId: d.sessionId, registrationId: d.registrationId } });
    }
    await this.audit.log({ actorId: u.id, action: d.present ? 'attendance.mark' : 'attendance.unmark', entityType: 'event_registrations', entityId: d.registrationId, details: { sessionId: d.sessionId.toString() } });
    return { ok: true };
  }

  /** A user by exact mobile number, to add as event staff (managers of their own events can't browse the user list). */
  @RequireAnyPermission(...MANAGERS) @Get('events/:id/find-user') async findUser(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Query() q: FindUserQuery) {
    await this.access.assertManage(u, id);
    const phone = normalizeIranMobile(toLatinDigits(q.phone));
    if (!phone) throw badRequest('bad_phone', 'شمارهٔ موبایل معتبر نیست');
    const user = await this.prisma.user.findUnique({ where: { phone }, select: { id: true, firstNameFa: true, lastNameFa: true, phone: true, avatarUrl: true, isActive: true } });
    if (!user || !user.isActive) throw notFound('user_not_found', 'کاربری با این شماره پیدا نشد');
    const { isActive: _, ...rest } = user;
    return rest;
  }

  @RequireAnyPermission(...MANAGERS) @Get('events/:id/teams') async teams(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    await this.access.assertManage(u, id);
    return this.prisma.eventTeam.findMany({ where: { eventId: id }, orderBy: { createdAt: 'asc' }, include: { leaderUser: { select: { id: true, firstNameFa: true, lastNameFa: true, phone: true } }, eventRegistrations: { where: { status: { not: 'cancelled' } }, select: { id: true, status: true, user: { select: { firstNameFa: true, lastNameFa: true } } } } } });
  }

  // competition scores (one row per entrant per round)
  @RequireAnyPermission(...MANAGERS) @Put('events/:id/scores') async scores(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: ScoresDto) {
    await this.access.assertManage(u, id);
    const e = await this.prisma.event.findUniqueOrThrow({ where: { id } });
    for (const s of d.entries) {
      if (e.isTeamBased ? !s.teamId || s.registrationId : !s.registrationId || s.teamId) throw badRequest('score_entrant', e.isTeamBased ? 'برای رویداد تیمی teamId بفرستید' : 'برای رویداد انفرادی registrationId بفرستید');
    }
    const teamIds = d.entries.filter((s) => s.teamId).map((s) => s.teamId!);
    const regIds = d.entries.filter((s) => s.registrationId).map((s) => s.registrationId!);
    if (teamIds.length && (await this.prisma.eventTeam.count({ where: { id: { in: teamIds }, eventId: id } })) !== new Set(teamIds.map(String)).size) throw badRequest('bad_entrant', 'تیم متعلق به این رویداد نیست');
    if (regIds.length && (await this.prisma.eventRegistration.count({ where: { id: { in: regIds }, eventId: id, status: 'confirmed' } })) !== new Set(regIds.map(String)).size) throw badRequest('bad_entrant', 'شرکت‌کننده متعلق به این رویداد نیست');
    await this.prisma.$transaction(async (tx) => {
      for (const s of d.entries) {
        const where = s.teamId ? { teamId: s.teamId, roundNo: s.roundNo } : { registrationId: s.registrationId, roundNo: s.roundNo };
        const data = { score: s.score, roundLabelFa: s.roundLabelFa ?? null, bestTimeMs: s.bestTimeMs ?? null, isDisqualified: s.isDisqualified ?? false, note: s.note ?? null, recordedBy: u.id, recordedAt: new Date() };
        const cur = await tx.competitionScore.findFirst({ where });
        if (cur) await tx.competitionScore.update({ where: { id: cur.id }, data });
        else await tx.competitionScore.create({ data: { ...data, eventId: id, teamId: s.teamId ?? null, registrationId: s.registrationId ?? null, roundNo: s.roundNo } });
      }
    });
    await this.audit.log({ actorId: u.id, action: 'event.scores', entityType: 'competition_scores', entityId: id, details: { entries: d.entries.length } });
    return { rows: await leaderboard(this.prisma, id) };
  }

  /** Every recorded score (one per entrant per round) and the standings they make. */
  @RequireAnyPermission(...MANAGERS) @Get('events/:id/scores') async scoreRows(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    await this.access.assertManage(u, id);
    const [scores, rows] = await Promise.all([
      this.prisma.competitionScore.findMany({ where: { eventId: id }, orderBy: [{ roundNo: 'asc' }, { id: 'asc' }], select: { id: true, teamId: true, registrationId: true, roundNo: true, roundLabelFa: true, score: true, bestTimeMs: true, isDisqualified: true, note: true, recordedAt: true, recordedBy2: { select: { firstNameFa: true, lastNameFa: true } } } }),
      leaderboard(this.prisma, id),
    ]);
    return { scores, rows };
  }

  // submissions
  @RequireAnyPermission(...MANAGERS) @Get('events/:id/submissions') async submissions(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Query('status') status?: string) {
    await this.access.assertManage(u, id);
    return this.prisma.eventSubmission.findMany({ where: { eventId: id, status }, orderBy: { createdAt: 'asc' }, include: { user: { select: { id: true, firstNameFa: true, lastNameFa: true, phone: true, email: true } }, reviewedBy2: { select: { firstNameFa: true, lastNameFa: true } } } });
  }
  @RequireAnyPermission(...MANAGERS) @Post('submissions/:id/review') @HttpCode(200) async review(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: ReviewSubmissionDto) {
    const s = await this.prisma.eventSubmission.findUnique({ where: { id }, include: { user: { select: { phone: true } }, event: { select: { titleFa: true } } } });
    if (!s) throw notFound();
    await this.access.assertManage(u, s.eventId);
    if (s.status === 'withdrawn') throw badRequest('withdrawn', 'این اثر پس گرفته شده');
    await this.prisma.eventSubmission.update({ where: { id }, data: { status: d.status, reviewNote: d.reviewNote ?? null, reviewedBy: u.id, reviewedAt: new Date() } });
    await this.sms.sendText(s.user.phone, d.status === 'accepted' ? `اثر شما «${s.title}» برای «${s.event.titleFa}» پذیرفته شد.` : `اثر شما «${s.title}» برای «${s.event.titleFa}» پذیرفته نشد. جزئیات در پنل کاربری.`);
    await this.audit.log({ actorId: u.id, action: `submission.${d.status}`, entityType: 'event_submissions', entityId: id });
    return { ok: true };
  }

  // certificates
  @RequirePermission('certificates.issue') @Get('events/:id/certificates') async eligibility(@Param('id', ParseBigIntPipe) id: bigint) {
    const { event, rows } = await this.certs.eligibility(id);
    return { hasCertificate: event.hasCertificate, minAttendance: event.certificateMinAttendance, ended: event.endsAt <= new Date(), rows };
  }
  @RequirePermission('certificates.issue') @Post('events/:id/certificates') issue(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Query('beforeEnd') beforeEnd?: string) {
    return this.certs.issueForEvent(u, id, { beforeEnd: beforeEnd === 'true' });
  }
  @RequirePermission('certificates.issue') @Post('events/:id/certificates/one') issueOne(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: IssueOneDto) {
    return this.certs.issueOne(u, id, d.registrationId);
  }
  @RequireAnyPermission('certificates.issue', 'certificates.revoke') @Get('certificates') async certificates(@Query() q: CertificatesQuery) {
    const and: Prisma.CertificateWhereInput[] = [];
    if (q.q) and.push({ OR: [{ code: { contains: q.q.trim().toUpperCase() } }, { recipientNameFa: { contains: q.q.trim() } }, { recipientNameEn: { contains: q.q.trim(), mode: 'insensitive' } }] });
    if (q.type) and.push({ certType: q.type });
    if (q.status) and.push({ revokedAt: q.status === 'valid' ? null : { not: null } });
    if (q.eventId) and.push({ eventId: q.eventId });
    const where: Prisma.CertificateWhereInput = { AND: and };
    const [items, total] = await Promise.all([
      this.prisma.certificate.findMany({ where, orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }], ...pageArgs(q), include: { event: { select: { id: true, titleFa: true } }, course: { select: { id: true, titleFa: true } } } }),
      this.prisma.certificate.count({ where }),
    ]);
    return paged(items, total, q);
  }
  @RequireAnyPermission('certificates.issue', 'certificates.revoke') @Get('certificates/stats') stats() {
    return this.certs.stats();
  }
  @RequirePermission('certificates.issue') @Post('certificates/legacy') legacy(@CurrentUser() u: AuthUser, @Body() d: LegacyCertificateDto) {
    return this.certs.legacy(u, d);
  }
  /** Sample certificate with the current template (background_url, colors, signer settings). */
  @RequirePermission('certificates.issue') @Get('certificates/preview') async preview(@Query('kind') kind: string | undefined, @Res() res: Response) {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    res.send(await this.certs.preview(kind === 'completion' ? 'completion' : 'attendance'));
  }
  @RequirePermission('certificates.issue') @Post('certificates/render-all') @HttpCode(200) renderAll() {
    return this.certs.rerenderAll();
  }
  @RequirePermission('certificates.issue') @Post('certificates/:id/render') @HttpCode(200) async rerender(@Param('id', ParseBigIntPipe) id: bigint) {
    await this.certs.render(id);
    return this.prisma.certificate.findUniqueOrThrow({ where: { id }, select: { code: true, pdfUrl: true } });
  }
  @RequirePermission('certificates.revoke') @Post('certificates/:id/revoke') @HttpCode(200) revoke(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: RevokeDto) {
    return this.certs.revoke(u, id, d.reason);
  }

  // discount codes
  @RequirePermission('discounts.manage') @Get('discounts') discounts(@Query() q: PageQuery) {
    return this.prisma.discountCode.findMany({ where: q.q ? { code: { contains: q.q.toUpperCase() } } : {}, orderBy: { createdAt: 'desc' }, include: { event: { select: { id: true, titleFa: true } } } });
  }
  /** What a code can be limited to: events that aren't over or cancelled, and published courses. */
  @RequirePermission('discounts.manage') @Get('discounts/targets') async targets() {
    const [events, courses] = await Promise.all([
      this.prisma.event.findMany({ where: { status: { in: ['draft', 'published'] }, endsAt: { gt: new Date() } }, orderBy: { startsAt: 'asc' }, select: { id: true, titleFa: true, startsAt: true, price: true, status: true } }),
      this.prisma.course.findMany({ where: { status: 'published' }, orderBy: { titleFa: 'asc' }, select: { id: true, titleFa: true, price: true } }),
    ]);
    return { events, courses };
  }
  private discountData(d: DiscountDto) {
    if ((d.percentOff ?? null) === null === ((d.amountOff ?? null) === null)) throw badRequest('discount_kind', 'یا درصد تخفیف یا مبلغ تخفیف، فقط یکی');
    const scope = d.appliesTo ?? 'all';
    if (scope === 'one_event' && !d.eventId) throw badRequest('discount_scope', 'رویداد را انتخاب کنید');
    if (scope === 'one_course' && !d.courseId) throw badRequest('discount_scope', 'دوره را انتخاب کنید');
    if (d.validFrom && d.validUntil && d.validUntil <= d.validFrom) throw badRequest('discount_window', 'پایان اعتبار باید بعد از شروعش باشد');
    return { code: d.code, percentOff: d.percentOff ?? null, amountOff: d.amountOff ?? null, appliesTo: scope, eventId: scope === 'one_event' ? d.eventId! : null, courseId: scope === 'one_course' ? d.courseId! : null, membersOnly: d.membersOnly ?? false, maxUses: d.maxUses ?? null, validFrom: d.validFrom ?? null, validUntil: d.validUntil ?? null, isActive: d.isActive ?? true };
  }
  @RequirePermission('discounts.manage') @Post('discounts') async addDiscount(@CurrentUser() u: AuthUser, @Body() d: DiscountDto) {
    const r = await this.prisma.discountCode.create({ data: this.discountData(d) });
    await this.audit.log({ actorId: u.id, action: 'discount.create', entityType: 'discount_codes', entityId: r.id, details: { code: r.code } });
    return r;
  }
  @RequirePermission('discounts.manage') @Put('discounts/:id') async editDiscount(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: DiscountDto) {
    const cur = await this.prisma.discountCode.findUnique({ where: { id } });
    if (!cur) throw notFound();
    const data = this.discountData(d);
    if (cur.usedCount > 0 && (data.code !== cur.code || data.percentOff !== cur.percentOff || data.amountOff !== cur.amountOff)) throw badRequest('discount_used', 'کدِ استفاده‌شده را فقط می‌شود غیرفعال کرد یا مهلت/سقفش را عوض کرد');
    if (data.maxUses !== null && data.maxUses < cur.usedCount) throw badRequest('discount_uses', `تا الان ${cur.usedCount} بار استفاده شده`);
    const r = await this.prisma.discountCode.update({ where: { id }, data });
    await this.audit.log({ actorId: u.id, action: 'discount.update', entityType: 'discount_codes', entityId: id });
    return r;
  }
}
