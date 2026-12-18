import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { diskStorage } from 'multer';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import type { AuthUser } from '../auth/auth.types';
import { clientIp } from '../auth/tokens.service';
import { CurrentUser, Public, RequireAnyPermission } from '../common/decorators/auth.decorators';
import { PageQuery } from '../common/dto/common.dto';
import { ParseBigIntPipe } from '../common/pipes';
import { UPLOAD_KINDS, uploadLimits } from '../storage/storage.service';
import { notFound } from '../common/errors';
import { AttachmentsService } from './attachments.service';
import { CourseAccess } from './course-access';
import {
  AdminCoursesQuery,
  AnnounceDto,
  PresaleDto,
  RefundRequestDto,
  AnswersDto,
  AttachmentDto,
  CourseDto,
  CoursesQuery,
  CurriculumDto,
  EnrollDto,
  ExamDto,
  InstructorsDto,
  ProgressDto,
  QuestionDto,
  ReviewDto,
} from './courses.dto';
import { AdminCoursesService, CoursesService, EDITORS } from './courses.service';
import { EnrollmentsService } from './enrollments.service';
import { ExamsService } from './exams.service';
import { PlaybackService } from './playback.service';
import { VodService } from './vod.service';

@ApiTags('courses')
@Controller()
export class CoursesController {
  constructor(
    private courses: CoursesService,
    private enrollments: EnrollmentsService,
    private exams: ExamsService,
    private playback: PlaybackService,
    private attachments: AttachmentsService,
  ) {}

  @Public() @Get('courses') list(@Query() q: CoursesQuery) {
    return this.courses.listPublic(q);
  }
  @Public() @Get('courses/:slug') one(@Param('slug') slug: string, @CurrentUser() u?: AuthUser) {
    return this.courses.getPublic(slug, u);
  }
  /** Video link for a lesson: free previews for everyone, the rest for enrolled students. */
  @Public() @Throttle({ default: { limit: 60, ttl: 60_000 } }) @Get('lessons/:id/play') play(
    @Param('id', ParseBigIntPipe) id: bigint,
    @Req() req: Request,
    @CurrentUser() u?: AuthUser,
  ) {
    return this.enrollments.play(u, id, clientIp(req), req.headers['user-agent'] ?? null);
  }
  /** The player's own playback, after its stream stopped: still open, replaced by another device, or over. */
  @Throttle({ default: { limit: 30, ttl: 60_000 } }) @Get('me/playback/:id') playbackStatus(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.playback.status(u.id, id);
  }
  /** A lesson attachment, for the signed-in viewer only (enrolled, the course's staff, or a free-preview lesson). */
  @ApiExcludeEndpoint()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('me/attachments/:id')
  async attachment(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Res() res: Response) {
    const f = await this.attachments.open(u, id);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (f.kind === 'redirect') return res.redirect(302, f.url);
    const st = await stat(f.path).catch(() => null);
    if (!st) throw notFound();
    res.setHeader('Content-Type', f.type);
    res.setHeader('Content-Length', String(st.size));
    res.setHeader('Content-Disposition', f.disposition);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    createReadStream(f.path).pipe(res);
  }

  @Post('courses/:slug/quote') @HttpCode(200) quote(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: EnrollDto) {
    return this.enrollments.quote(u, slug, d.discountCode);
  }
  @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('courses/:slug/enroll') enroll(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: EnrollDto) {
    return this.enrollments.enroll(u, slug, d.discountCode);
  }

  @Get('me/courses/:slug/waitlist') waitlisted(@CurrentUser() u: AuthUser, @Param('slug') slug: string) {
    return this.courses.waitlisted(u, slug);
  }
  @Throttle({ default: { limit: 20, ttl: 60_000 } }) @Post('me/courses/:slug/waitlist') @HttpCode(200) join(@CurrentUser() u: AuthUser, @Param('slug') slug: string) {
    return this.courses.joinWaitlist(u, slug);
  }
  @Delete('me/courses/:slug/waitlist') leave(@CurrentUser() u: AuthUser, @Param('slug') slug: string) {
    return this.courses.leaveWaitlist(u, slug);
  }
  /** A pre-sale's buyer asks for a full refund before the course is published (finance refunds it). */
  @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('me/courses/:slug/refund-request') @HttpCode(200) refundRequest(
    @CurrentUser() u: AuthUser,
    @Param('slug') slug: string,
    @Body() d: RefundRequestDto,
  ) {
    return this.enrollments.requestRefund(u, slug, d.note);
  }
  @Delete('me/courses/:slug/refund-request') cancelRefundRequest(@CurrentUser() u: AuthUser, @Param('slug') slug: string) {
    return this.enrollments.cancelRefundRequest(u, slug);
  }
  @Get('me/courses') mine(@CurrentUser() u: AuthUser) {
    return this.enrollments.listMine(u.id);
  }
  @Get('me/courses/:slug') course(@CurrentUser() u: AuthUser, @Param('slug') slug: string) {
    return this.enrollments.mine(u.id, slug);
  }
  @Post('me/enrollments/:id/pay') @HttpCode(200) pay(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.enrollments.pay(u, id);
  }
  @Throttle({ default: { limit: 30, ttl: 60_000 } }) @Post('me/lessons/:id/progress') @HttpCode(200) progress(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: ProgressDto,
  ) {
    return this.enrollments.progress(u.id, id, d);
  }

  @Post('me/courses/:slug/exam/attempts') start(@CurrentUser() u: AuthUser, @Param('slug') slug: string) {
    return this.exams.start(u.id, slug);
  }
  @Get('me/exam-attempts/:id') attempt(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.exams.view(u.id, id);
  }
  @Put('me/exam-attempts/:id/answers') save(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: AnswersDto) {
    return this.exams.save(u.id, id, d);
  }
  @Post('me/exam-attempts/:id/submit') @HttpCode(200) submit(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.exams.submit(u.id, id);
  }
}

@ApiTags('admin · courses')
@Controller('admin')
export class AdminCoursesController {
  constructor(
    private courses: CoursesService,
    private exams: ExamsService,
    private vod: VodService,
    private access: CourseAccess,
    private adminCourses: AdminCoursesService,
  ) {}

  @RequireAnyPermission(...EDITORS) @Get('courses') list(@CurrentUser() u: AuthUser, @Query() q: AdminCoursesQuery) {
    return this.courses.listAdmin(u, q);
  }
  @RequireAnyPermission(...EDITORS) @Post('courses') create(@CurrentUser() u: AuthUser, @Body() d: CourseDto) {
    return this.courses.create(u, d);
  }
  @RequireAnyPermission(...EDITORS) @Get('courses/:id') one(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.courses.getAdmin(u, id);
  }
  @RequireAnyPermission('courses.manage') @Get('courses/:id/stats') stats(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.courses.adminStats(u, id);
  }
  @RequireAnyPermission(...EDITORS) @Put('courses/:id') update(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: CourseDto) {
    return this.courses.update(u, id, d);
  }
  @RequireAnyPermission(...EDITORS) @Put('courses/:id/curriculum') curriculum(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: CurriculumDto) {
    return this.courses.setCurriculum(u, id, d);
  }
  @RequireAnyPermission('courses.manage') @Put('courses/:id/instructors') instructors(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: InstructorsDto,
  ) {
    return this.courses.setInstructors(u, id, d);
  }
  @RequireAnyPermission(...EDITORS) @Post('courses/:id/submit') @HttpCode(200) submit(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.courses.submit(u, id);
  }
  @RequireAnyPermission('courses.publish') @Post('courses/:id/review') @HttpCode(200) review(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: ReviewDto,
  ) {
    return this.courses.review(u, id, d);
  }
  /** On the site as «به‌زودی» (page, syllabus, «خبرم کن») until it's published, or off it. */
  @RequireAnyPermission('courses.manage') @Post('courses/:id/announce') @HttpCode(200) announce(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: AnnounceDto,
  ) {
    return this.courses.announce(u, id, d.on);
  }
  /** Sell a «به‌زودی» video course before it's published, with the day it's promised for (or stop selling). */
  @RequireAnyPermission('courses.manage') @Post('courses/:id/presale') @HttpCode(200) presale(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: PresaleDto,
  ) {
    return this.courses.presale(u, id, d);
  }
  /** «خبرم کن» on this course: names and numbers (for an in-person course, the pre-registration list). */
  @RequireAnyPermission('courses.manage', 'courses.view_students') @Get('courses/:id/waitlist') waitlist(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.courses.waitlist(u, id);
  }
  @RequireAnyPermission('courses.manage') @Post('courses/:id/archive') @HttpCode(200) archive(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.courses.archive(u, id, true);
  }
  @RequireAnyPermission('courses.manage') @Post('courses/:id/unarchive') @HttpCode(200) unarchive(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.courses.archive(u, id, false);
  }

  /** MP4 up to 4GB, field "file". local driver: ready at once; arvan: processing until Arvan finishes. */
  @RequireAnyPermission('courses.manage', 'courses.upload_video')
  @Post('lessons/:id/video')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { storage: diskStorage({ destination: tmpdir() }), limits: uploadLimits(UPLOAD_KINDS.video.maxBytes) }))
  async video(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @UploadedFile() file: Express.Multer.File) {
    await this.access.assertEdit(u, await this.access.courseOfLesson(id), 'courses.upload_video');
    return this.vod.upload(id, u.id, file);
  }
  @RequireAnyPermission(...EDITORS) @Post('lessons/:id/attachments') attach(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: AttachmentDto) {
    return this.courses.addAttachment(u, id, d);
  }
  @RequireAnyPermission(...EDITORS) @Delete('attachments/:id') detach(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.courses.removeAttachment(u, id);
  }

  /**
   * Students with progress, best exam score and last activity (courses.view_students for instructors), plus the
   * course's funnel: enrolled → started → half way → all videos → passed the exam.
   */
  @RequireAnyPermission('courses.manage', 'courses.view_students') @Get('courses/:id/students') students(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Query() q: PageQuery,
  ) {
    return this.adminCourses.students(u, id, q);
  }

  // exams
  @RequireAnyPermission('courses.manage', 'exams.manage_own') @Get('courses/:id/exam') exam(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.exams.getForCourse(u, id);
  }
  @RequireAnyPermission('courses.manage', 'exams.manage_own') @Put('courses/:id/exam') saveExam(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: ExamDto,
  ) {
    return this.exams.upsert(u, id, d);
  }
  @RequireAnyPermission('courses.manage', 'exams.manage_own') @Post('exams/:id/questions') addQ(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: QuestionDto,
  ) {
    return this.exams.addQuestion(u, id, d);
  }
  @RequireAnyPermission('courses.manage', 'exams.manage_own') @Put('questions/:id') editQ(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: QuestionDto,
  ) {
    return this.exams.updateQuestion(u, id, d);
  }
  @RequireAnyPermission('courses.manage', 'exams.manage_own') @Delete('questions/:id') delQ(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.exams.removeQuestion(u, id);
  }
}
