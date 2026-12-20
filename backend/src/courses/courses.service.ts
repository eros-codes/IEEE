import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { pageArgs, paged, PageQuery } from '../common/dto/common.dto';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { jalaliDay as jalali, tehranToday } from '../common/utils/date';
import { sanitizeBody } from '../common/utils/html';
import { AppConfig } from '../config/app-config';
import { uniqueSlug } from '../common/utils/slug';
import { Prisma } from '../generated/prisma/client';
import { RevalidateService } from '../frontend/revalidate.service';
import { SmsService } from '../notify/sms.service';
import { PrismaService } from '../prisma/prisma.service';
import { PrivateStorage, StorageService } from '../storage/storage.service';
import { isPrivateAttachment, PRIVATE_PREFIX } from './attachments.service';
import { CourseAccess } from './course-access';
import { AdminCoursesQuery, AttachmentDto, CourseDto, CoursesQuery, CurriculumDto, InstructorsDto, PresaleDto, ReviewDto } from './courses.dto';
import { BEFORE_PUBLISHING, HELD_UNTIL_PUBLISHED } from './presale';
import { VodService } from './vod.service';
export const EDITORS = ['courses.manage', 'courses.manage_own'] as const;

const CARD = {
  id: true,
  slug: true,
  titleFa: true,
  titleEn: true,
  summaryFa: true,
  summaryEn: true,
  coverUrl: true,
  level: true,
  contentLang: true,
  price: true,
  listPrice: true,
  memberPrice: true,
  tierDiscount: true,
  hasCertificate: true,
  isFeatured: true,
  publishedAt: true,
  status: true,
  delivery: true,
  presale: true,
  startsOn: true,
  courseInstructors: { orderBy: { sortOrder: 'asc' }, select: { speaker: { select: { id: true, fullNameFa: true, fullNameEn: true, photoUrl: true, headlineFa: true } } } },
} satisfies Prisma.CourseSelect;

/** Lessons & total minutes per course, counting only lessons whose video is ready. Every id gets an answer (zeros if none). */
type CourseStats = { lessons: number; seconds: number; students: number };
async function stats(prisma: PrismaService, ids: bigint[]): Promise<(id: bigint) => CourseStats> {
  if (!ids.length) return () => ({ lessons: 0, seconds: 0, students: 0 });
  const rows = await prisma.$queryRaw<{ course_id: bigint; lessons: bigint; seconds: bigint | null }[]>`
    SELECT s.course_id, COUNT(l.id) AS lessons, SUM(l.duration_seconds) AS seconds
    FROM course_sections s JOIN course_lessons l ON l.section_id = s.id
    WHERE s.course_id = ANY(${ids}) AND l.video_status = 'ready' GROUP BY s.course_id`;
  const students = await prisma.enrollment.groupBy({ by: ['courseId'], where: { courseId: { in: ids }, status: 'active' }, _count: { _all: true } });
  return (id) => {
    const r = rows.find((x) => x.course_id === id);
    return { lessons: Number(r?.lessons ?? 0), seconds: Number(r?.seconds ?? 0), students: students.find((x) => x.courseId === id)?._count._all ?? 0 };
  };
}
const shapeCard = <T extends { courseInstructors: { speaker: unknown }[] }>({ courseInstructors, ...c }: T) => ({
  ...c,
  instructors: courseInstructors.map((i): T['courseInstructors'][number]['speaker'] => i.speaker),
});

/**
 * On the site: published courses, and those announced before they're published («به‌زودی»: page, syllabus and
 * «خبرم کن», nothing to buy). An announced course stays on the site while it's in review.
 */
export const VISIBLE = {
  OR: [{ status: 'published' }, { announcedAt: { not: null }, status: { in: ['draft', 'in_review', 'changes_requested'] } }],
} satisfies Prisma.CourseWhereInput;

/** A course card for visitors: `comingSoon` instead of the review status. */
const publicCard = <T extends { status: string; presale: boolean; startsOn: Date | null; courseInstructors: { speaker: unknown }[] }>(r: T) => {
  const { status, presale, startsOn, ...c } = shapeCard(r);
  const comingSoon = status !== 'published';
  // pre-sale and its promised day only mean something before publishing
  return { ...c, comingSoon, presale: comingSoon && presale, startsOn: comingSoon ? startsOn : null };
};

@Injectable()
export class CoursesService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Courses');
  private timer?: NodeJS.Timeout;

  constructor(
    private prisma: PrismaService,
    private access: CourseAccess,
    private audit: AuditService,
    private vod: VodService,
    private storage: StorageService,
    private priv: PrivateStorage,
    private sms: SmsService,
    private cfg: AppConfig,
    private rv: RevalidateService,
  ) {}

  onModuleInit() {
    // late pre-sales, hourly; like the other periodic work, only on the process that works the queue
    if (this.cfg.get('NODE_ENV') !== 'test' && this.cfg.get('QUEUE_WORKER'))
      this.timer = setInterval(() => void this.remindLate().catch((e: Error) => this.log.warn(`late pre-sales: ${e.message}`)), 3_600_000).unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // ───────── public ─────────
  async listPublic(q: CoursesQuery) {
    const where: Prisma.CourseWhereInput = {
      ...VISIBLE,
      level: q.level,
      isFeatured: q.featured,
      ...(q.free ? { price: 0n, status: 'published' } : {}), // a course still to come has no price yet when it's 0
      ...(q.q
        ? { OR: [{ titleFa: { contains: q.q, mode: 'insensitive' } }, { titleEn: { contains: q.q, mode: 'insensitive' } }, { summaryFa: { contains: q.q, mode: 'insensitive' } }] }
        : {}),
    };
    const [rows, total] = await Promise.all([
      // the ones to come after those you can take now
      this.prisma.course.findMany({
        where,
        select: CARD,
        orderBy: [{ sortOrder: 'asc' }, { publishedAt: { sort: 'desc', nulls: 'last' } }, { announcedAt: 'desc' }],
        ...pageArgs(q),
      }),
      this.prisma.course.count({ where }),
    ]);
    const st = await stats(
      this.prisma,
      rows.map((r) => r.id),
    );
    return paged(
      rows.map((r) => ({ ...publicCard(r), ...st(r.id) })),
      total,
      q,
    );
  }

  /**
   * Course page: curriculum titles only (no video ids); free-preview lessons are marked. A course still to come
   * shows every planned lesson (titles only); a published one only those whose video is ready.
   */
  async getPublic(slug: string, viewer?: AuthUser) {
    const c = await this.prisma.course.findFirst({
      where: { slug, ...VISIBLE },
      select: {
        ...CARD,
        descriptionFa: true,
        descriptionEn: true,
        prerequisitesFa: true,
        prerequisitesEn: true,
        outcomesFa: true,
        outcomesEn: true,
        courseSections: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            titleFa: true,
            titleEn: true,
            courseLessons: {
              orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
              select: { id: true, titleFa: true, titleEn: true, durationSeconds: true, isFreePreview: true, videoStatus: true },
            },
          },
        },
      },
    });
    if (!c) throw notFound('course_not_found', 'دوره پیدا نشد');
    const [st, exam, mine] = await Promise.all([
      stats(this.prisma, [c.id]),
      this.prisma.exam.findFirst({
        where: { courseId: c.id, isActive: true },
        select: { passingScore: true, timeLimitMinutes: true, maxAttempts: true, questionsPerAttempt: true, _count: { select: { examQuestions: true } } },
      }),
      viewer
        ? this.prisma.enrollment.findUnique({
            where: { courseId_userId: { courseId: c.id, userId: viewer.id } },
            select: { id: true, status: true, completedAt: true, refundRequestedAt: true },
          })
        : null,
    ]);
    const { courseSections, ...rest } = publicCard(c);
    return {
      ...rest,
      ...st(c.id),
      sections: courseSections.map((s) => ({
        ...s,
        lessons: s.courseLessons.filter((l) => rest.comingSoon || l.videoStatus === 'ready').map(({ videoStatus, ...l }) => l),
        courseLessons: undefined,
      })),
      exam: exam
        ? {
            passingScore: exam.passingScore,
            timeLimitMinutes: exam.timeLimitMinutes,
            maxAttempts: exam.maxAttempts,
            questions: exam.questionsPerAttempt ?? exam._count.examQuestions,
          }
        : null,
      myEnrollment: mine && mine.status !== 'refunded' ? mine : null,
    };
  }

  // ───────── admin ─────────
  async listAdmin(u: AuthUser, q: AdminCoursesQuery) {
    const where: Prisma.CourseWhereInput = { AND: [await this.access.manageableWhere(u), { status: q.status }, q.q ? { titleFa: { contains: q.q, mode: 'insensitive' } } : {}] };
    const [rows, total] = await Promise.all([
      this.prisma.course.findMany({
        where,
        select: { ...CARD, submittedAt: true, reviewNote: true, updatedAt: true, announcedAt: true, delayNotifiedAt: true, _count: { select: { waitlist: true } } },
        orderBy: { updatedAt: 'desc' },
        ...pageArgs(q),
      }),
      this.prisma.course.count({ where }),
    ]);
    const ids = rows.map((r) => r.id);
    const [st, revenue, counts] = await Promise.all([
      stats(this.prisma, ids),
      this.prisma.enrollment.groupBy({ by: ['courseId'], where: { courseId: { in: ids }, status: 'active' }, _sum: { amount: true } }),
      // the tabs' counters, within what this person may see
      this.prisma.course.groupBy({ by: ['status'], where: await this.access.manageableWhere(u), _count: { _all: true } }),
    ]);
    return {
      ...paged(
        rows.map((r) => ({ ...shapeCard(r), ...st(r.id), revenue: (revenue.find((x) => x.courseId === r.id)?._sum.amount ?? 0n).toString() })),
        total,
        q,
      ),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
    };
  }

  /** For the admin course page: buyers, completions and money (refunded sales left out). */
  async adminStats(u: AuthUser, id: bigint) {
    if (!this.access.isAdmin(u)) throw forbidden();
    const [active, refunded, completed, money, passed] = await Promise.all([
      this.prisma.enrollment.count({ where: { courseId: id, status: 'active' } }),
      this.prisma.enrollment.count({ where: { courseId: id, status: 'refunded' } }),
      this.prisma.enrollment.count({ where: { courseId: id, status: 'active', completedAt: { not: null } } }),
      this.prisma.enrollment.aggregate({ where: { courseId: id, status: 'active' }, _sum: { amount: true } }),
      this.prisma.examAttempt.groupBy({ by: ['enrollmentId'], where: { enrollment: { courseId: id }, passed: true } }).then((r) => r.length),
    ]);
    return { students: active, refunded, completed, passed, revenue: (money._sum.amount ?? 0n).toString() };
  }

  async getAdmin(u: AuthUser, id: bigint) {
    if (!(await this.access.canEdit(u, id)) && !(await this.access.isInstructor(u, id))) throw (await this.prisma.course.findUnique({ where: { id } })) ? forbidden() : notFound();
    return this.prisma.course
      .findUniqueOrThrow({
        where: { id },
        include: {
          courseInstructors: { orderBy: { sortOrder: 'asc' }, include: { speaker: { select: { id: true, fullNameFa: true, photoUrl: true, userId: true } } } },
          courseSections: {
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            include: {
              courseLessons: {
                orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
                include: { lessonAttachments: true, _count: { select: { lessonProgresses: true } } },
                omit: { videoAssetId: true },
              },
            },
          },
          reviewedBy2: { select: { firstNameFa: true, lastNameFa: true } },
          // buyers (a pre-sale's before publishing) and refund requests still open
          _count: { select: { waitlist: true, enrollments: { where: { status: 'active' } } } },
        },
      })
      .then(async (c) => ({
        ...c,
        refundRequests: await this.prisma.enrollment.count({ where: { courseId: id, status: 'active', refundRequestedAt: { not: null } } }),
      }));
  }

  private data(
    d: CourseDto,
    admin: boolean,
    cur?: {
      price: bigint;
      listPrice: bigint | null;
      memberPrice: bigint | null;
      tierDiscount: boolean;
      isFeatured: boolean;
      sortOrder: number;
      delivery: string;
      presale: boolean;
    },
  ) {
    const price = admin ? (d.price ?? cur?.price ?? 0n) : (cur?.price ?? 0n);
    const memberPrice = admin ? (d.memberPrice === undefined ? (cur?.memberPrice ?? null) : d.memberPrice) : (cur?.memberPrice ?? null);
    const listPrice = admin ? (d.listPrice === undefined ? (cur?.listPrice ?? null) : d.listPrice) : (cur?.listPrice ?? null);
    if (memberPrice !== null && memberPrice > price) throw badRequest('member_price', 'قیمت اعضا نباید از قیمت عادی بیشتر باشد');
    if (listPrice !== null && listPrice <= price) throw badRequest('list_price', 'قیمت قبلی باید از قیمت فعلی بیشتر باشد');
    const delivery = admin ? (d.delivery ?? cur?.delivery ?? 'video') : (cur?.delivery ?? 'video');
    if (cur?.presale && price === 0n) throw badRequest('presale_needs_price', 'دوره در پیش‌فروش است؛ اول پیش‌فروش را خاموش کنید');
    if (cur?.presale && delivery !== 'video') throw badRequest('presale_needs_video', 'پیش‌فروش فقط برای دورهٔ ویدیویی است؛ اول پیش‌فروش را خاموش کنید');
    return {
      titleFa: d.titleFa,
      titleEn: d.titleEn ?? null,
      summaryFa: d.summaryFa ?? null,
      summaryEn: d.summaryEn ?? null,
      descriptionFa: d.descriptionFa ? sanitizeBody(d.descriptionFa) : null,
      descriptionEn: d.descriptionEn ? sanitizeBody(d.descriptionEn) : null,
      prerequisitesFa: d.prerequisitesFa ?? null,
      prerequisitesEn: d.prerequisitesEn ?? null,
      outcomesFa: d.outcomesFa ?? null,
      outcomesEn: d.outcomesEn ?? null,
      coverUrl: d.coverUrl ?? null,
      level: d.level ?? null,
      contentLang: d.contentLang ?? 'fa',
      hasCertificate: d.hasCertificate ?? true,
      price,
      memberPrice,
      tierDiscount: admin ? (d.tierDiscount ?? cur?.tierDiscount ?? true) : (cur?.tierDiscount ?? true),
      listPrice,
      isFeatured: admin ? (d.isFeatured ?? cur?.isFeatured ?? false) : (cur?.isFeatured ?? false),
      sortOrder: admin ? (d.sortOrder ?? cur?.sortOrder ?? 0) : (cur?.sortOrder ?? 0),
      delivery,
    };
  }

  /** Admins create any course; an instructor (courses.manage_own) creates one with themselves as instructor. */
  async create(u: AuthUser, d: CourseDto) {
    const admin = this.access.isAdmin(u);
    const sp = admin ? null : await this.access.mySpeakerId(u);
    if (!admin && !sp) throw badRequest('no_speaker_profile', 'پروفایل مدرس شما ساخته نشده است؛ با مدیر سایت تماس بگیرید');
    if (d.slug && (await this.prisma.course.findUnique({ where: { slug: d.slug } }))) throw badRequest('slug_taken', 'این نامک قبلاً استفاده شده است');
    const slug = d.slug ?? (await uniqueSlug(d.titleEn || d.titleFa, async (s) => !!(await this.prisma.course.findUnique({ where: { slug: s } })), 'course'));
    const c = await this.prisma.course.create({
      data: { ...this.data(d, admin), slug, createdBy: u.id, ...(sp ? { courseInstructors: { create: [{ speakerId: sp, canEdit: true }] } } : {}) },
    });
    await this.audit.log({ actorId: u.id, action: 'course.create', entityType: 'courses', entityId: c.id });
    return this.getAdmin(u, c.id);
  }

  async update(u: AuthUser, id: bigint, d: CourseDto) {
    await this.access.assertEdit(u, id);
    const cur = await this.prisma.course.findUniqueOrThrow({ where: { id } });
    if (d.slug && d.slug !== cur.slug && (await this.prisma.course.findUnique({ where: { slug: d.slug } }))) throw badRequest('slug_taken', 'این نامک قبلاً استفاده شده است');
    await this.prisma.course.update({ where: { id }, data: { ...this.data(d, this.access.isAdmin(u), cur), slug: d.slug ?? cur.slug, updatedAt: new Date() } });
    await this.audit.log({ actorId: u.id, action: 'course.update', entityType: 'courses', entityId: id });
    return this.getAdmin(u, id);
  }

  /** Sections/lessons with an id are kept & reordered; missing ones are deleted unless a student already has progress on them. */
  async setCurriculum(u: AuthUser, id: bigint, d: CurriculumDto) {
    await this.access.assertEdit(u, id);
    const cur = await this.prisma.courseSection.findMany({ where: { courseId: id }, include: { courseLessons: { include: { _count: { select: { lessonProgresses: true } } } } } });
    const curLessons = cur.flatMap((s) => s.courseLessons);
    const keepS = new Set(d.sections.filter((s) => s.id).map((s) => s.id!.toString()));
    const keepL = new Set(
      d.sections
        .flatMap((s) => s.lessons)
        .filter((l) => l.id)
        .map((l) => l.id!.toString()),
    );
    for (const s of d.sections) {
      if (s.id && !cur.some((c) => c.id === s.id)) throw badRequest('bad_section', 'فصل متعلق به این دوره نیست');
      for (const l of s.lessons) if (l.id && !curLessons.some((c) => c.id === l.id)) throw badRequest('bad_lesson', 'درس متعلق به این دوره نیست');
    }
    const dropL = curLessons.filter((l) => !keepL.has(l.id.toString()));
    if (dropL.some((l) => l._count.lessonProgresses > 0)) throw badRequest('lesson_has_progress', 'درسی که دانشجو دیده حذف نمی‌شود');
    const dropS = cur.filter((s) => !keepS.has(s.id.toString()));
    await this.prisma.$transaction(async (tx) => {
      // lessons may move between sections: place every kept lesson first, then delete what's gone
      for (const [si, s] of d.sections.entries()) {
        const sec = s.id
          ? await tx.courseSection.update({ where: { id: s.id }, data: { titleFa: s.titleFa, titleEn: s.titleEn ?? null, sortOrder: si } })
          : await tx.courseSection.create({ data: { courseId: id, titleFa: s.titleFa, titleEn: s.titleEn ?? null, sortOrder: si } });
        for (const [li, l] of s.lessons.entries()) {
          const data = {
            sectionId: sec.id,
            titleFa: l.titleFa,
            titleEn: l.titleEn ?? null,
            descriptionFa: l.descriptionFa ?? null,
            descriptionEn: l.descriptionEn ?? null,
            isFreePreview: l.isFreePreview ?? false,
            sortOrder: li,
            // entered by hand only where the video's own length is unknown: without a length a lesson can't count as watched
            ...(l.durationSeconds && !curLessons.find((c) => c.id === l.id)?.durationSeconds ? { durationSeconds: l.durationSeconds } : {}),
          };
          if (l.id) await tx.courseLesson.update({ where: { id: l.id }, data });
          else await tx.courseLesson.create({ data });
        }
      }
      await tx.lessonAttachment.deleteMany({ where: { lessonId: { in: dropL.map((l) => l.id) } } });
      await tx.courseLesson.deleteMany({ where: { id: { in: dropL.map((l) => l.id) } } });
      await tx.courseSection.deleteMany({ where: { id: { in: dropS.map((s) => s.id) } } });
      await tx.course.update({ where: { id }, data: { updatedAt: new Date() } });
    });
    for (const l of dropL) if (l.videoAssetId) await this.vod.removeAsset(l.videoAssetId);
    return this.getAdmin(u, id);
  }

  async setInstructors(u: AuthUser, id: bigint, d: InstructorsDto) {
    if (!this.access.isAdmin(u)) throw forbidden();
    if (new Set(d.items.map((i) => i.speakerId.toString())).size !== d.items.length) throw badRequest('duplicate_instructor', 'یک مدرس دو بار آمده');
    if ((await this.prisma.speaker.count({ where: { id: { in: d.items.map((i) => i.speakerId) } } })) !== d.items.length) throw badRequest('unknown_speaker', 'مدرس پیدا نشد');
    const total = d.items.reduce((s, i) => s + (i.revenueSharePercent ?? 0), 0);
    if (total > 100) throw badRequest('share_over_100', 'جمع سهم مدرس‌ها بیشتر از ۱۰۰٪ است');
    await this.prisma.$transaction([
      this.prisma.courseInstructor.deleteMany({ where: { courseId: id } }),
      this.prisma.courseInstructor.createMany({
        data: d.items.map((i, k) => ({ courseId: id, speakerId: i.speakerId, canEdit: i.canEdit ?? true, revenueSharePercent: i.revenueSharePercent ?? null, sortOrder: k })),
      }),
    ]);
    await this.audit.log({
      actorId: u.id,
      action: 'course.instructors',
      entityType: 'course_instructors',
      entityId: id,
      details: { items: d.items.map((i) => `${i.speakerId}:${i.revenueSharePercent ?? 0}%`) },
    });
    return this.getAdmin(u, id);
  }

  async addAttachment(u: AuthUser, lessonId: bigint, d: AttachmentDto) {
    await this.access.assertEdit(u, await this.access.courseOfLesson(lessonId));
    // a file from POST /admin/uploads/attachment, in private storage (see AttachmentsService)
    const size = isPrivateAttachment(d.fileUrl) ? await this.priv.size(d.fileUrl.slice(PRIVATE_PREFIX.length)) : null;
    if (size === null) throw badRequest('bad_file', 'فایل را از طریق آپلود پیوست بفرستید');
    return this.prisma.lessonAttachment.create({ data: { lessonId, title: d.title, fileUrl: d.fileUrl, sizeBytes: size } });
  }
  async removeAttachment(u: AuthUser, id: bigint) {
    const a = await this.prisma.lessonAttachment.findUnique({ where: { id } });
    if (!a) throw notFound();
    await this.access.assertEdit(u, await this.access.courseOfLesson(a.lessonId));
    await this.prisma.lessonAttachment.delete({ where: { id } });
    // the same uploaded file can be attached to several lessons (or, pasted by its URL, to another course's lesson):
    // the file goes only with the last attachment that uses it
    const stillUsed = await this.prisma.lessonAttachment.count({ where: { fileUrl: a.fileUrl } });
    if (!stillUsed) {
      if (isPrivateAttachment(a.fileUrl)) await this.priv.remove(a.fileUrl.slice(PRIVATE_PREFIX.length)).catch(() => undefined);
      else {
        const k = this.storage.keyFromUrl(a.fileUrl);
        if (k) await this.storage.remove(k).catch(() => undefined);
      }
    }
    return { ok: true };
  }

  // ───────── review workflow ─────────
  /** Instructor: draft / changes_requested → in_review. Needs at least one lesson with a ready video. */
  async submit(u: AuthUser, id: bigint) {
    await this.access.assertEdit(u, id);
    const c = await this.prisma.course.findUniqueOrThrow({ where: { id } });
    if (!['draft', 'changes_requested'].includes(c.status)) throw badRequest('bad_status', 'این دوره در حال بررسی یا منتشرشده است');
    const ready = await this.prisma.courseLesson.count({ where: { section: { courseId: id }, videoStatus: 'ready' } });
    if (!ready) throw badRequest('no_lessons', 'حداقل یک درس با ویدیوی آماده لازم است');
    await this.prisma.course.update({ where: { id }, data: { status: 'in_review', submittedAt: new Date() } });
    await this.audit.log({ actorId: u.id, action: 'course.submit', entityType: 'courses', entityId: id });
    return { ok: true };
  }

  /** courses.publish: approve (→ published) or ask for changes with a note. Admins may publish a draft directly. */
  async review(u: AuthUser, id: bigint, d: ReviewDto) {
    if (!this.access.has(u, 'courses.publish')) throw forbidden();
    const c = await this.prisma.course.findUnique({ where: { id } });
    if (!c) throw notFound();
    const allowed = d.decision === 'approve' ? ['in_review', 'changes_requested', 'draft', 'archived'] : ['in_review'];
    if (!allowed.includes(c.status)) throw badRequest('bad_status', 'این دوره در وضعیت مناسب برای این کار نیست');
    if (d.decision === 'request_changes' && !d.note) throw badRequest('note_required', 'توضیح تغییرات لازم را بنویسید');
    if (d.decision === 'approve' && !(await this.prisma.courseLesson.count({ where: { section: { courseId: id }, videoStatus: 'ready' } })))
      throw badRequest('no_lessons', 'حداقل یک درس با ویدیوی آماده لازم است');
    // conditional on the status read above: two reviewers deciding at once can't both go through (nor send the
    // «published» SMS twice)
    const first = d.decision === 'approve' && !c.publishedAt;
    const r = await this.prisma.course.updateMany({
      where: { id, status: c.status },
      data:
        d.decision === 'approve'
          ? { status: 'published', publishedAt: c.publishedAt ?? new Date(), reviewedBy: u.id, reviewNote: d.note ?? null }
          : { status: 'changes_requested', reviewedBy: u.id, reviewNote: d.note },
    });
    if (!r.count) throw conflict('bad_status', 'وضعیت دوره هم‌اکنون تغییر کرد؛ صفحه را تازه کنید');
    await this.audit.log({ actorId: u.id, action: `course.${d.decision}`, entityType: 'courses', entityId: id, details: d.note ? { note: d.note } : undefined });
    if (d.decision === 'approve') {
      this.rv.queue(['courses']);
      if (first) await this.firstPublished(id, c.titleFa, c.slug);
      await this.notifyWaitlist(id);
    }
    return { ok: true };
  }

  /**
   * Published for the first time: the instructors' held shares of pre-sales start their refund window now, and
   * the buyers get an SMS (waitlisted people who bought aren't texted twice: notifyWaitlist skips them).
   */
  private async firstPublished(id: bigint, titleFa: string, slug: string) {
    await this.prisma.instructorEarning.updateMany({
      where: { courseId: id, status: 'pending', availableAt: HELD_UNTIL_PUBLISHED },
      data: { availableAt: new Date(Date.now() + this.cfg.get('EARNINGS_HOLD_DAYS') * 86_400_000) },
    });
    const buyers = await this.prisma.enrollment.findMany({ where: { courseId: id, status: 'active' }, select: { userId: true, user: { select: { phone: true } } } });
    const link = `${this.cfg.get('APP_URL').replace(/\/$/, '')}/courses/${encodeURIComponent(slug)}`;
    for (const b of buyers)
      await this.sms.notify(b.user.phone, `دورهٔ «${titleFa}» که پیش‌خرید کرده‌اید منتشر شد؛ از پنل کاربری › دوره‌ها شروع کنید: ${link}`).catch(() => undefined);
    if (buyers.length)
      await this.prisma.courseWaitlist.updateMany({ where: { courseId: id, userId: { in: buyers.map((b) => b.userId) }, notifiedAt: null }, data: { notifiedAt: new Date() } });
  }

  /**
   * courses.manage: sell a «به‌زودی» course before it's published, with the day it's promised for. Moving that
   * day texts the buyers (they may ask for their money back) and re-arms the «it's late» SMS.
   */
  async presale(u: AuthUser, id: bigint, d: PresaleDto) {
    if (!this.access.isAdmin(u)) throw forbidden();
    const c = await this.prisma.course.findUnique({ where: { id } });
    if (!c) throw notFound();
    if (d.on) {
      if (!c.announcedAt || !BEFORE_PUBLISHING.includes(c.status)) throw badRequest('not_coming_soon', 'فقط دورهٔ «به‌زودی» که هنوز منتشر نشده پیش‌فروش می‌شود');
      if (c.delivery !== 'video') throw badRequest('presale_needs_video', 'دورهٔ حضوری پیش‌فروش نمی‌شود؛ پیش‌ثبت‌نامش همان لیست انتظار است');
      if (c.price === 0n) throw badRequest('presale_needs_price', 'برای پیش‌فروش، اول قیمت دوره را تعیین کنید');
      if (!d.startsOn) throw badRequest('starts_on_required', 'تاریخ انتشار دوره را تعیین کنید');
    }
    const startsOn = d.startsOn ? new Date(`${d.startsOn}T00:00:00Z`) : c.startsOn;
    if (d.on && startsOn && startsOn < tehranToday()) throw badRequest('starts_on_past', 'تاریخ انتشار نباید گذشته باشد');
    const moved = !!startsOn && !!c.startsOn && startsOn.getTime() !== c.startsOn.getTime();
    await this.prisma.course.update({
      where: { id },
      data: { presale: d.on, startsOn, ...(moved || !c.startsOn ? { delayNotifiedAt: null } : {}) },
    });
    await this.audit.log({
      actorId: u.id,
      action: d.on ? 'course.presale' : 'course.presale_off',
      entityType: 'courses',
      entityId: id,
      details: { startsOn: startsOn?.toISOString().slice(0, 10) ?? null, ...(moved ? { from: c.startsOn!.toISOString().slice(0, 10) } : {}) },
    });
    if (moved && startsOn! > c.startsOn!)
      await this.textBuyers(
        id,
        (t) => `انتشار دورهٔ «${t}» که پیش‌خرید کرده‌اید به ${jalali(startsOn!)} موکول شد. اگر نمی‌خواهید منتظر بمانید، از صفحهٔ دوره درخواست بازپرداخت کامل بدهید.`,
      );
    this.rv.queue(['courses']);
    return this.getAdmin(u, id);
  }

  /**
   * Pre-sold courses whose promised day has passed without publishing: one SMS to their buyers (with the way to
   * get their money back). The admins see these courses marked late in the panel. Run hourly by the queue worker.
   */
  async remindLate() {
    const late = await this.prisma.course.findMany({
      where: { presale: true, status: { in: BEFORE_PUBLISHING }, startsOn: { lt: tehranToday() }, delayNotifiedAt: null },
      select: { id: true },
    });
    for (const c of late) {
      // claimed first: two workers can't both send it
      const r = await this.prisma.course.updateMany({ where: { id: c.id, delayNotifiedAt: null }, data: { delayNotifiedAt: new Date() } });
      if (r.count)
        await this.textBuyers(
          c.id,
          (t) => `انتشار دورهٔ «${t}» که پیش‌خرید کرده‌اید از تاریخ اعلام‌شده عقب افتاده. اگر نمی‌خواهید منتظر بمانید، از صفحهٔ دوره درخواست بازپرداخت کامل بدهید.`,
        );
    }
    return late.length;
  }

  private async textBuyers(id: bigint, text: (titleFa: string) => string) {
    const c = await this.prisma.course.findUniqueOrThrow({ where: { id }, select: { titleFa: true } });
    const buyers = await this.prisma.enrollment.findMany({ where: { courseId: id, status: 'active' }, select: { user: { select: { phone: true } } } });
    for (const b of buyers) await this.sms.notify(b.user.phone, text(c.titleFa)).catch(() => undefined);
  }

  // ───────── «به‌زودی»: announcing, «خبرم کن» ─────────
  /** courses.manage: put a course that isn't published on the site as «به‌زودی», or take it off. */
  async announce(u: AuthUser, id: bigint, on: boolean) {
    if (!this.access.isAdmin(u)) throw forbidden();
    const c = await this.prisma.course.findUnique({ where: { id }, select: { status: true, announcedAt: true, presale: true } });
    if (!c) throw notFound();
    if (on && ['published', 'archived'].includes(c.status)) throw badRequest('bad_status', 'دورهٔ منتشرشده یا بایگانی‌شده «به‌زودی» نمی‌شود');
    if (!!c.announcedAt === on) return { ok: true };
    // people who bought it must still find its page
    if (!on && (c.presale || (await this.prisma.enrollment.count({ where: { courseId: id, status: 'active' } }))))
      throw badRequest('has_buyers', 'این دوره پیش‌فروش شده یا خریدار دارد؛ از سایت برداشته نمی‌شود');
    await this.prisma.course.update({ where: { id }, data: { announcedAt: on ? new Date() : null } });
    await this.audit.log({ actorId: u.id, action: on ? 'course.announce' : 'course.unannounce', entityType: 'courses', entityId: id });
    this.rv.queue(['courses']);
    return { ok: true };
  }

  private async comingSoon(slug: string) {
    const c = await this.prisma.course.findFirst({ where: { slug, ...VISIBLE }, select: { id: true, status: true } });
    if (!c) throw notFound('course_not_found', 'دوره پیدا نشد');
    return c;
  }

  /** Whether this person is on the course's list. */
  async waitlisted(u: AuthUser, slug: string) {
    const c = await this.comingSoon(slug);
    return { waitlisted: !!(await this.prisma.courseWaitlist.findUnique({ where: { courseId_userId: { courseId: c.id, userId: u.id } } })) };
  }

  /** «خبرم کن»: an SMS when the course is published (only while it's still to come). */
  async joinWaitlist(u: AuthUser, slug: string) {
    const c = await this.comingSoon(slug);
    if (c.status === 'published') throw badRequest('already_published', 'این دوره منتشر شده است؛ همین حالا ثبت‌نام کنید');
    await this.prisma.courseWaitlist.upsert({ where: { courseId_userId: { courseId: c.id, userId: u.id } }, create: { courseId: c.id, userId: u.id }, update: {} });
    return { waitlisted: true };
  }

  async leaveWaitlist(u: AuthUser, slug: string) {
    const c = await this.comingSoon(slug);
    await this.prisma.courseWaitlist.deleteMany({ where: { courseId: c.id, userId: u.id } });
    return { waitlisted: false };
  }

  /** The list, for whoever may see the course's students (the organizers' pre-registration list too). */
  async waitlist(u: AuthUser, id: bigint) {
    await this.access.assertViewStudents(u, id);
    const rows = await this.prisma.courseWaitlist.findMany({
      where: { courseId: id },
      orderBy: { createdAt: 'asc' },
      // like the students list: an instructor sees names, contact details stay with the admins
      select: {
        createdAt: true,
        notifiedAt: true,
        user: { select: { id: true, firstNameFa: true, lastNameFa: true, ...(this.access.isAdmin(u) ? { phone: true, email: true } : {}) } },
      },
    });
    return rows;
  }

  /** On publishing: one SMS to everyone still waiting, once. */
  private async notifyWaitlist(id: bigint) {
    const c = await this.prisma.course.findUniqueOrThrow({ where: { id }, select: { titleFa: true, slug: true } });
    const waiting = await this.prisma.courseWaitlist.findMany({ where: { courseId: id, notifiedAt: null }, select: { userId: true, user: { select: { phone: true } } } });
    if (!waiting.length) return;
    const link = `${this.cfg.get('APP_URL').replace(/\/$/, '')}/courses/${encodeURIComponent(c.slug)}`;
    // with Redis these are only queued; a failed one doesn't stop the rest
    for (const w of waiting) await this.sms.notify(w.user.phone, `دورهٔ «${c.titleFa}» منتشر شد و ثبت‌نامش باز است: ${link}`).catch(() => undefined);
    await this.prisma.courseWaitlist.updateMany({ where: { courseId: id, userId: { in: waiting.map((w) => w.userId) } }, data: { notifiedAt: new Date() } });
  }

  async archive(u: AuthUser, id: bigint, archived: boolean) {
    if (!this.access.isAdmin(u)) throw forbidden();
    const c = await this.prisma.course.findUnique({ where: { id } });
    if (!c) throw notFound();
    if (archived && c.status !== 'published') throw badRequest('bad_status', 'فقط دورهٔ منتشرشده بایگانی می‌شود');
    if (!archived && c.status !== 'archived') throw badRequest('bad_status', 'دوره بایگانی نیست');
    // archived: hidden from the catalogue, enrolled students keep access
    await this.prisma.course.update({ where: { id }, data: { status: archived ? 'archived' : 'published' } });
    await this.audit.log({ actorId: u.id, action: archived ? 'course.archive' : 'course.unarchive', entityType: 'courses', entityId: id });
    return { ok: true };
  }
}

@Injectable()
export class AdminCoursesService {
  constructor(
    private access: CourseAccess,
    private prisma: PrismaService,
  ) {}

  /**
   * Students with progress, best exam score and last activity (courses.view_students for instructors), plus the
   * course's funnel: enrolled → started → half way → all videos → passed the exam.
   */
  async students(u: AuthUser, id: bigint, q: PageQuery) {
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
}
