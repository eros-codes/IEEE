import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Matches, ValidateIf } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequireAnyPermission } from '../common/decorators/auth.decorators';
import { OptText, OptUrl, Text } from '../common/dto/fields';
import { badRequest, forbidden } from '../common/errors';
import { RevalidateService } from '../frontend/revalidate.service';
import { PrismaService } from '../prisma/prisma.service';
import { isOwnFileUrl, StorageService } from '../storage/storage.service';
import { CourseAccess } from './course-access';

/** Anyone who teaches: the instructor role has all four. */
const TEACHERS = ['courses.manage_own', 'courses.view_students', 'exams.manage_own', 'earnings.view_own'] as const;

class MySpeakerDto {
  @ApiProperty() @Text(3, 200) fullNameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) fullNameEn?: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'دکترای مخابرات، دانشگاه تبریز' }) @OptText(200) headlineFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) bioFa?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'from POST /admin/uploads/image' }) @OptUrl() photoUrl?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @OptUrl()
  @ValidateIf((_, v) => !!v)
  @Matches(/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\//i, { message: 'لینک لینکدین باید با https://linkedin.com/ شروع بشه' })
  linkedinUrl?: string | null;
}

const MY_SPEAKER = { id: true, fullNameFa: true, fullNameEn: true, headlineFa: true, bioFa: true, photoUrl: true, linkedinUrl: true, isActive: true } as const;

/**
 * The instructor panel on the site: one call for the dashboard (my courses with their numbers, latest student
 * activity) and the instructor's own public profile. Course editing, exams, students and earnings use the
 * existing /admin/courses/* and /me/earnings endpoints, which already limit an instructor to their own courses.
 */
@ApiTags('teaching')
@Controller('me')
export class TeachingController {
  constructor(
    private prisma: PrismaService,
    private access: CourseAccess,
    private audit: AuditService,
    private rv: RevalidateService,
    private storage: StorageService,
  ) {}

  @RequireAnyPermission(...TEACHERS) @Get('teaching') async summary(@CurrentUser() u: AuthUser) {
    const speaker = await this.prisma.speaker.findFirst({ where: { userId: u.id }, select: { id: true, fullNameFa: true, photoUrl: true } });
    const where = await this.access.manageableWhere(u);
    const courses = await this.prisma.course.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 50,
      select: {
        id: true,
        slug: true,
        titleFa: true,
        coverUrl: true,
        status: true,
        reviewNote: true,
        submittedAt: true,
        publishedAt: true,
        updatedAt: true,
        hasCertificate: true,
        courseInstructors: { where: { speakerId: speaker?.id ?? -1n }, select: { canEdit: true, revenueSharePercent: true } },
        exam: { select: { id: true, isActive: true, _count: { select: { examQuestions: true } } } },
      },
    });
    const ids = courses.map((c) => c.id);
    if (!ids.length) return { speaker, courses: [], recent: [] };

    const [lessons, enrollments, passed, certs, recent] = await Promise.all([
      this.prisma.courseLesson.findMany({ where: { section: { courseId: { in: ids } } }, select: { videoStatus: true, section: { select: { courseId: true } } } }),
      this.prisma.enrollment.findMany({
        where: { courseId: { in: ids }, status: 'active' },
        select: { courseId: true, enrolledAt: true, _count: { select: { lessonProgresses: { where: { completedAt: { not: null } } } } } },
      }),
      this.prisma.examAttempt.findMany({
        where: { passed: true, enrollment: { courseId: { in: ids }, status: 'active' } },
        distinct: ['enrollmentId'],
        select: { enrollment: { select: { courseId: true } } },
      }),
      this.prisma.certificate.groupBy({ by: ['courseId'], where: { courseId: { in: ids }, revokedAt: null }, _count: { _all: true } }),
      // the latest watching across my courses: one row per student and course
      this.prisma.lessonProgress.findMany({
        where: { enrollment: { courseId: { in: ids }, status: 'active' } },
        orderBy: { updatedAt: 'desc' },
        take: 300,
        select: {
          updatedAt: true,
          enrollment: {
            select: {
              id: true,
              courseId: true,
              user: { select: { firstNameFa: true, lastNameFa: true, avatarUrl: true } },
              _count: { select: { lessonProgresses: { where: { completedAt: { not: null } } } } },
            },
          },
        },
      }),
    ]);
    const ready = new Map<bigint, number>();
    const all = new Map<bigint, number>();
    for (const l of lessons) {
      all.set(l.section.courseId, (all.get(l.section.courseId) ?? 0) + 1);
      if (l.videoStatus === 'ready') ready.set(l.section.courseId, (ready.get(l.section.courseId) ?? 0) + 1);
    }
    const pct = (done: number, courseId: bigint) => {
      const t = ready.get(courseId) ?? 0;
      return t ? Math.min(100, Math.floor((done * 100) / t)) : 0;
    };
    const weekAgo = Date.now() - 7 * 86_400_000;

    return {
      speaker,
      courses: courses.map(({ courseInstructors, exam, ...c }) => {
        const mine = enrollments.filter((e) => e.courseId === c.id);
        return {
          ...c,
          canEdit: this.access.isAdmin(u) || !!courseInstructors[0]?.canEdit,
          sharePercent: courseInstructors[0]?.revenueSharePercent ?? null,
          lessons: all.get(c.id) ?? 0,
          readyLessons: ready.get(c.id) ?? 0,
          students: mine.length,
          newStudents: mine.filter((e) => e.enrolledAt.getTime() >= weekAgo).length,
          avgProgress: mine.length ? Math.round(mine.reduce((s, e) => s + pct(e._count.lessonProgresses, c.id), 0) / mine.length) : 0,
          passed: passed.filter((p) => p.enrollment.courseId === c.id).length,
          certificates: certs.find((x) => x.courseId === c.id)?._count._all ?? 0,
          exam: exam ? { id: exam.id, isActive: exam.isActive, questions: exam._count.examQuestions } : null,
        };
      }),
      recent: recent
        .filter((r, i) => recent.findIndex((x) => x.enrollment.id === r.enrollment.id) === i)
        .slice(0, 8)
        .map((r) => ({
          enrollmentId: r.enrollment.id,
          name: `${r.enrollment.user.firstNameFa} ${r.enrollment.user.lastNameFa}`,
          avatarUrl: r.enrollment.user.avatarUrl,
          course: { id: r.enrollment.courseId, titleFa: courses.find((c) => c.id === r.enrollment.courseId)!.titleFa },
          progressPercent: pct(r.enrollment._count.lessonProgresses, r.enrollment.courseId),
          lastActivityAt: r.updatedAt,
        })),
    };
  }

  @RequireAnyPermission(...TEACHERS) @Get('speaker') async speaker(@CurrentUser() u: AuthUser) {
    return this.prisma.speaker.findFirst({ where: { userId: u.id }, select: MY_SPEAKER });
  }

  /** The instructor edits their own public profile (shown on course and event pages). */
  @RequireAnyPermission(...TEACHERS) @Put('speaker') async saveSpeaker(@CurrentUser() u: AuthUser, @Body() d: MySpeakerDto) {
    const s = await this.prisma.speaker.findFirst({ where: { userId: u.id }, select: { id: true } });
    if (!s) throw forbidden('no_speaker_profile', 'پروفایل مدرس شما ساخته نشده؛ با ادمین تماس بگیرید');
    // a photo must be one uploaded to our own storage
    if (d.photoUrl && !isOwnFileUrl(this.storage, d.photoUrl, 'images')) throw badRequest('bad_photo', 'عکس رو از طریق دکمهٔ «تغییر عکس» آپلود کن');
    const out = await this.prisma.speaker.update({
      where: { id: s.id },
      data: {
        fullNameFa: d.fullNameFa,
        fullNameEn: d.fullNameEn ?? null,
        headlineFa: d.headlineFa ?? null,
        bioFa: d.bioFa ?? null,
        photoUrl: d.photoUrl ?? null,
        linkedinUrl: d.linkedinUrl ?? null,
      },
      select: MY_SPEAKER,
    });
    await this.audit.log({ actorId: u.id, action: 'speaker.update_own', entityType: 'speakers', entityId: s.id });
    this.rv.queue(['speakers', 'events', 'courses']);
    return out;
  }
}
