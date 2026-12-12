import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { diskStorage } from 'multer';
import { tmpdir } from 'node:os';
import { clientIp } from '../auth/tokens.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequireAnyPermission } from '../common/decorators/auth.decorators';
import { pageArgs, paged, PageQuery } from '../common/dto/common.dto';
import { ParseBigIntPipe } from '../common/pipes';
import { PrismaService } from '../prisma/prisma.service';
import { UPLOAD_KINDS, uploadLimits } from '../storage/storage.service';
import { CourseAccess } from './course-access';
import {
  AdminCoursesQuery,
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
import { CoursesService } from './courses.service';
import { EnrollmentsService } from './enrollments.service';
import { ExamsService } from './exams.service';
import { VodService } from './vod.service';

@ApiTags('courses')
@Controller()
export class CoursesController {
  constructor(
    private courses: CoursesService,
    private enrollments: EnrollmentsService,
    private exams: ExamsService,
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
    return this.enrollments.play(u, id, clientIp(req));
  }

  @Post('courses/:slug/quote') @HttpCode(200) quote(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: EnrollDto) {
    return this.enrollments.quote(u, slug, d.discountCode);
  }
  @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('courses/:slug/enroll') enroll(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() d: EnrollDto) {
    return this.enrollments.enroll(u, slug, d.discountCode);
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

const EDITORS = ['courses.manage', 'courses.manage_own'] as const;

@ApiTags('admin · courses')
@Controller('admin')
export class AdminCoursesController {
  constructor(
    private courses: CoursesService,
    private exams: ExamsService,
    private vod: VodService,
    private access: CourseAccess,
    private prisma: PrismaService,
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
  @RequireAnyPermission('courses.manage', 'courses.view_students') @Get('courses/:id/students') async students(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Query() q: PageQuery,
  ) {
    await this.access.assertViewStudents(u, id);
    const active = { courseId: id, status: 'active' };
    const where = { ...active, ...(q.q ? { user: { OR: [{ firstNameFa: { contains: q.q } }, { lastNameFa: { contains: q.q } }] } } : {}) };
    const total = await this.prisma.courseLesson.count({ where: { section: { courseId: id }, videoStatus: 'ready' } });
    const pct = (done: number) => (total ? Math.min(100, Math.floor((done * 100) / total)) : 0);
    const [rows, count, everyone, passed] = await Promise.all([
      this.prisma.enrollment.findMany({
        where,
        orderBy: { enrolledAt: 'desc' },
        ...pageArgs(q),
        select: {
          id: true,
          enrolledAt: true,
          videosCompletedAt: true,
          completedAt: true,
          amount: true,
          // instructors see names, not contact details
          user: { select: { id: true, firstNameFa: true, lastNameFa: true, avatarUrl: true, ...(this.access.isAdmin(u) ? { phone: true, email: true } : {}) } },
          _count: { select: { lessonProgresses: { where: { completedAt: { not: null } } }, examAttempts: { where: { submittedAt: { not: null } } } } },
          examAttempts: { where: { submittedAt: { not: null } }, orderBy: { scorePercent: 'desc' }, take: 1, select: { scorePercent: true, passed: true } },
          lessonProgresses: { orderBy: { updatedAt: 'desc' }, take: 1, select: { updatedAt: true } },
        },
      }),
      this.prisma.enrollment.count({ where }),
      this.prisma.enrollment.findMany({
        where: active,
        select: { videosCompletedAt: true, _count: { select: { lessonProgresses: true } }, lessonProgresses: { where: { completedAt: { not: null } }, select: { id: true } } },
      }),
      this.prisma.examAttempt.findMany({ where: { passed: true, enrollment: active }, distinct: ['enrollmentId'], select: { enrollmentId: true } }),
    ]);
    const funnel = {
      enrolled: everyone.length,
      started: everyone.filter((e) => e._count.lessonProgresses > 0).length,
      half: everyone.filter((e) => pct(e.lessonProgresses.length) >= 50).length,
      videosDone: everyone.filter((e) => e.videosCompletedAt).length,
      passed: passed.length,
    };
    return {
      ...paged(
        rows.map(({ _count, examAttempts, lessonProgresses, ...r }) => ({
          ...r,
          progressPercent: pct(_count.lessonProgresses),
          attempts: _count.examAttempts,
          bestScore: examAttempts[0]?.scorePercent ?? null,
          passed: examAttempts[0]?.passed ?? null,
          lastActivityAt: lessonProgresses[0]?.updatedAt ?? null,
        })),
        count,
        q,
      ),
      funnel,
    };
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
