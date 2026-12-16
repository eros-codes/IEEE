import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiParam, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { diskStorage } from 'multer';
import { unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequireAnyPermission, RequirePermission } from '../common/decorators/auth.decorators';
import { PageQuery } from '../common/dto/common.dto';
import { badRequest } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { ProtectedFiles } from '../storage/protected-files';
import { UPLOAD_KINDS, uploadLimits } from '../storage/storage.service';
import { AttendanceService } from './attendance.service';
import { CertificatesService } from './certificates.service';
import { CompetitionService } from './competition.service';
import { DiscountsService } from './discounts.service';
import {
  AdminEventsQuery,
  ArchiveDto,
  AdminRegistrationsQuery,
  AdminRegistrationStatusDto,
  AttendanceMarkDto,
  CheckinDto,
  DiscountDto,
  EventDto,
  EventSpeakersDto,
  EventSponsorsDto,
  EventStaffDto,
  FindUserQuery,
  FormFieldsDto,
  LegacyCertificateDto,
  CertificatesQuery,
  IssueOneDto,
  PublicEventsQuery,
  QuoteDto,
  RegisterDto,
  ReviewSubmissionDto,
  RevokeDto,
  ScoresDto,
  SetStatusDto,
  SubmissionDto,
} from './events.dto';
import { EventsService } from './events.service';
import { RegistrationsAdminService } from './registrations-admin.service';
import { RegistrationsService } from './registrations.service';
import { SubmissionsService } from './submissions.service';
import { isOver } from './series';

/*
 * HTTP only: routing, permissions, DTO validation, response shape. Every rule and every query lives in a service,
 * so it can be tested and reused without going through HTTP.
 */

// ───────────────────────── public + me ─────────────────────────
@ApiTags('events')
@Controller()
export class EventsController {
  constructor(
    private events: EventsService,
    private regs: RegistrationsService,
    private certs: CertificatesService,
    private competition: CompetitionService,
    private submissions: SubmissionsService,
    private files: ProtectedFiles,
  ) {}

  @Public() @Get('events') list(@Query() q: PublicEventsQuery) {
    return this.events.listPublic(q);
  }
  /** Logged-in viewers also get myRegistration (and the online link once confirmed). */
  @Public() @Get('events/:slug') one(@Param('slug') slug: string, @CurrentUser() u?: AuthUser) {
    return this.events.getPublic(slug, u);
  }
  @Public() @Get('events/:slug/leaderboard') board(@Param('slug') slug: string, @Query('round') round?: string) {
    return this.competition.publicBoard(slug, round);
  }

  @Post('events/:slug/quote') @HttpCode(200) quote(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: QuoteDto) {
    return this.regs.quote(u, slug, d.discountCode);
  }
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('events/:slug/register')
  register(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: RegisterDto) {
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

  /** Files from ordinary users: `form` (file questions, PDF/JPG/PNG ≤10MB), `submission` (PDF ≤20MB) or `article` (PDF/.docx ≤20MB). */
  @Post('me/uploads/:kind')
  @Throttle({ default: { limit: 20, ttl: 600_000 } })
  @ApiParam({ name: 'kind', enum: ['form', 'submission', 'article'] })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { storage: diskStorage({ destination: tmpdir() }), limits: uploadLimits(UPLOAD_KINDS.submission.maxBytes) }))
  async upload(@CurrentUser() u: AuthUser, @Param('kind') kind: string, @UploadedFile() file: Express.Multer.File) {
    if (kind !== 'form' && kind !== 'submission' && kind !== 'article') {
      if (file?.path) await unlink(file.path).catch(() => undefined);
      throw badRequest('bad_kind', 'نوع آپلود نامعتبر است');
    }
    // private: only this user and the event's managers (or, for an article, the publication's reviewers) can open it (GET /api/files/…)
    const r = await this.files.upload(kind, file, u.id);
    return { url: r.url, size: r.size, mime: r.mime };
  }

  // submissions (call for posters / abstracts)
  @Post('events/:slug/submissions') submit(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: SubmissionDto) {
    return this.submissions.submit(u, slug, d);
  }
  @Get('me/submissions') mySubs(@CurrentUser() u: AuthUser) {
    return this.submissions.mine(u.id);
  }
  @Patch('me/submissions/:id') editSub(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: SubmissionDto) {
    return this.submissions.edit(u, id, d);
  }
  @Post('me/submissions/:id/withdraw') @HttpCode(200) withdraw(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.submissions.withdraw(u, id);
  }

  // certificates
  // codes run in order (TBZ_000001, …): a person checks a few, a script would walk them all with names and events.
  // The site's certificate page asks as the visitor (not with the site key), so this limit is per visitor.
  @Throttle({ default: { limit: 30, ttl: 600_000 } })
  @Public()
  @Get('certificates/:code')
  verify(@Param('code') code: string) {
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
  constructor(private attendance: AttendanceService) {}

  /** Events running today that I can check people in for. */
  @Get('events') today(@CurrentUser() u: AuthUser) {
    return this.attendance.today(u);
  }
  /** Scan a ticket. Without sessionId: the session running now (from an hour before it starts), else the next one today. */
  @Post() @HttpCode(200) checkin(@CurrentUser() u: AuthUser, @Body() d: CheckinDto) {
    return this.attendance.checkin(u, d);
  }
}

// ───────────────────────── admin ─────────────────────────
const MANAGERS = ['events.manage', 'events.manage_own'] as const;

@ApiTags('admin · events')
@Controller('admin')
export class AdminEventsController {
  constructor(
    private events: EventsService,
    private regs: RegistrationsService,
    private regsAdmin: RegistrationsAdminService,
    private certs: CertificatesService,
    private attendance: AttendanceService,
    private competition: CompetitionService,
    private submissions: SubmissionsService,
    private discounts: DiscountsService,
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
  @RequireAnyPermission(...MANAGERS) @Put('events/:id') async update(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: EventDto) {
    const r = await this.events.update(u, id, d);
    // more seats (or no limit) now: people on the waitlist get them before anyone new
    return (await this.regs.promote(id)) ? this.events.getAdmin(u, id) : r;
  }
  @RequireAnyPermission(...MANAGERS) @Post('events/:id/status') @HttpCode(200) status(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: SetStatusDto,
  ) {
    return this.events.setStatus(u, id, d);
  }
  @RequireAnyPermission(...MANAGERS) @Delete('events/:id') @HttpCode(200) remove(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.events.remove(u, id);
  }
  @RequireAnyPermission(...MANAGERS) @Post('events/:id/archive') @HttpCode(200) archive(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: ArchiveDto,
  ) {
    return this.events.setArchived(u, id, d.archived);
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
  @RequireAnyPermission(...MANAGERS) @Get('events/:id/registrations') registrations(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Query() q: AdminRegistrationsQuery,
  ) {
    return this.regsAdmin.list(u, id, q);
  }
  /** Excel-friendly CSV (UTF-8 with BOM) with one column per form question. */
  @RequireAnyPermission(...MANAGERS)
  @Get('events/:id/registrations.csv')
  async csv(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Query() q: AdminRegistrationsQuery, @Res() res: Response) {
    const f = await this.regsAdmin.csv(u, id, q);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${f.filename}"`);
    res.send(f.body);
  }
  @RequireAnyPermission(...MANAGERS) @Patch('registrations/:id') regStatus(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: AdminRegistrationStatusDto,
  ) {
    return this.regsAdmin.setStatus(u, id, d.status, d.note);
  }
  /** A user by exact mobile number, to add as event staff. */
  @RequireAnyPermission(...MANAGERS) @Get('events/:id/find-user') findUser(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Query() q: FindUserQuery) {
    return this.regsAdmin.findUser(u, id, q);
  }

  // attendance
  @RequireAnyPermission(...MANAGERS) @Get('events/:id/attendance') sheet(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.attendance.sheet(u, id);
  }
  /** Mark someone present (or take it back) by hand: a forgotten ticket, a scan in the wrong session. */
  @RequireAnyPermission(...MANAGERS) @Put('events/:id/attendance') mark(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: AttendanceMarkDto) {
    return this.attendance.mark(u, id, d);
  }

  // competitions
  @RequireAnyPermission(...MANAGERS) @Get('events/:id/teams') teams(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.competition.teams(u, id);
  }
  @RequireAnyPermission(...MANAGERS) @Put('events/:id/scores') scores(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: ScoresDto) {
    return this.competition.setScores(u, id, d);
  }
  /** Every recorded score (one per entrant per round) and the standings they make. */
  @RequireAnyPermission(...MANAGERS) @Get('events/:id/scores') scoreRows(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.competition.scoreRows(u, id);
  }

  // submissions
  @RequireAnyPermission(...MANAGERS) @Get('events/:id/submissions') listSubmissions(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Query('status') status?: string,
  ) {
    return this.submissions.list(u, id, status);
  }
  @RequireAnyPermission(...MANAGERS) @Post('submissions/:id/review') @HttpCode(200) review(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: ReviewSubmissionDto,
  ) {
    return this.submissions.review(u, id, d);
  }

  // certificates
  @RequirePermission('certificates.issue') @Get('events/:id/certificates') async eligibility(@Param('id', ParseBigIntPipe) id: bigint) {
    const { event, rows } = await this.certs.eligibility(id);
    return { hasCertificate: event.hasCertificate, minAttendance: event.certificateMinAttendance, ended: isOver(event), rows };
  }
  @RequirePermission('certificates.issue') @Post('events/:id/certificates') issue(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Query('beforeEnd') beforeEnd?: string,
  ) {
    return this.certs.issueForEvent(u, id, { beforeEnd: beforeEnd === 'true' });
  }
  @RequirePermission('certificates.issue') @Post('events/:id/certificates/one') issueOne(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: IssueOneDto,
  ) {
    return this.certs.issueOne(u, id, d.registrationId);
  }
  @RequireAnyPermission('certificates.issue', 'certificates.revoke') @Get('certificates') certificates(@Query() q: CertificatesQuery) {
    return this.certs.list(q);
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
  @RequirePermission('certificates.issue') @Post('certificates/:id/render') @HttpCode(200) rerender(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.certs.rerender(id);
  }
  @RequirePermission('certificates.revoke') @Post('certificates/:id/revoke') @HttpCode(200) revoke(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: RevokeDto,
  ) {
    return this.certs.revoke(u, id, d.reason);
  }

  // discount codes
  @RequirePermission('discounts.manage') @Get('discounts') listDiscounts(@Query() q: PageQuery) {
    return this.discounts.list(q);
  }
  /** What a code can be limited to: events that aren't over or cancelled, and published courses. */
  @RequirePermission('discounts.manage') @Get('discounts/targets') targets() {
    return this.discounts.targets();
  }
  @RequirePermission('discounts.manage') @Post('discounts') addDiscount(@CurrentUser() u: AuthUser, @Body() d: DiscountDto) {
    return this.discounts.create(u, d);
  }
  @RequirePermission('discounts.manage') @Put('discounts/:id') editDiscount(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: DiscountDto) {
    return this.discounts.update(u, id, d);
  }
}
