import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { AppConfig } from '../config/app-config';
import { AfterCommit } from '../common/after-commit';
import { applyDiscount, discountHasRoom, takeDiscountUse } from '../events/registrations.service';
import { CertificatesService } from '../events/certificates.service';
import { Prisma } from '../generated/prisma/client';
import { SmsService } from '../notify/sms.service';
import { PaymentsService } from '../payments/payments.service';
import { TiersService } from '../memberships/tiers.service';
import { PrismaService } from '../prisma/prisma.service';
import { CourseAccess } from './course-access';
import { ProgressDto } from './courses.dto';
import { BLOCKED_MESSAGE, PlaybackService } from './playback.service';
import { HELD_UNTIL_PUBLISHED, PRESELLING } from './presale';
import { VodService } from './vod.service';

type Tx = Prisma.TransactionClient;
/** A lesson counts as watched at 90% of its length. */
const DONE_RATIO = 0.9;
const OPEN = ['published', 'archived']; // archived courses stay available to enrolled students

@Injectable()
export class EnrollmentsService implements OnModuleInit {
  private readonly log = new Logger('Enrollments');
  constructor(
    private prisma: PrismaService,
    private payments: PaymentsService,
    private certs: CertificatesService,
    private vod: VodService,
    private audit: AuditService,
    private sms: SmsService,
    private cfg: AppConfig,
    private access: CourseAccess,
    private tiers: TiersService,
    private playback: PlaybackService,
  ) {}

  onModuleInit() {
    this.payments.register('course', {
      canAccept: (tx, id) => this.canAccept(tx, id),
      onPaid: (tx, id, after) => this.onPaid(tx, id, after),
      onFailed: async (id) => {
        const e = await this.prisma.enrollment.findFirst({ where: { paymentId: id }, select: { course: { select: { slug: true } } } });
        return { redirectPath: e ? `/courses/${e.course.slug}` : '/payments/result' };
      },
      onRefunded: (tx, id, actor) => this.onRefunded(tx, id, actor),
    });
  }

  /** A course that can be bought: published, or pre-sold while still «به‌زودی». */
  private async course(slug: string) {
    const c = await this.prisma.course.findFirst({ where: { slug, OR: [{ status: 'published' }, PRESELLING] } });
    if (!c) throw notFound('course_not_found', 'دوره پیدا نشد');
    return c;
  }
  /** Price preview: member price, the member's tier discount, then a code. */
  async quote(u: AuthUser, slug: string, code?: string) {
    const c = await this.course(slug);
    const s = await this.tiers.standing(u.id);
    const p = this.tiers.price(c, s);
    const base = p.base;
    const r = await applyDiscount(this.prisma, code, { userId: u.id, isMember: s.isMember, base, courseId: c.id });
    return {
      price: c.price,
      listPrice: c.listPrice,
      memberPrice: c.memberPrice,
      isMember: s.isMember,
      tier: p.memberTier ? { kind: p.memberTier, off: p.tierOff } : null,
      base,
      discount: r.discount ? { code: r.discount.code, off: r.discount.off } : null,
      amount: r.amount,
    };
  }

  /** Free → active right away. Paid → pending_payment + gateway link (no seat limit, so no hold). */
  async enroll(u: AuthUser, slug: string, code?: string) {
    const c = await this.course(slug);
    const existing = await this.prisma.enrollment.findUnique({ where: { courseId_userId: { courseId: c.id, userId: u.id } } });
    if (existing?.status === 'active') throw conflict('already_enrolled', 'در این دوره ثبت‌نام کرده‌اید');
    // starting over from an unpaid attempt: its open payment is dropped (as when paying again)
    if (existing?.status === 'pending_payment' && existing.paymentId)
      await this.prisma.payment.updateMany({ where: { id: existing.paymentId, status: 'pending' }, data: { status: 'failed', failureReason: 'replaced by a new attempt' } });
    const s = await this.tiers.standing(u.id);
    const tiered = this.tiers.price(c, s);
    const priced = await applyDiscount(this.prisma, code, { userId: u.id, isMember: s.isMember, base: tiered.base, courseId: c.id });
    const status = priced.amount > 0n ? 'pending_payment' : 'active';
    const data = {
      status,
      amount: priced.amount,
      discountCodeId: priced.discount?.id ?? null,
      memberTier: tiered.memberTier,
      tierOff: tiered.memberTier ? tiered.tierOff : null,
      paymentId: null,
      enrolledAt: new Date(),
      videosCompletedAt: null,
      completedAt: null,
    };
    const e = await this.prisma.$transaction(async (tx) => {
      const row = existing ? await tx.enrollment.update({ where: { id: existing.id }, data }) : await tx.enrollment.create({ data: { ...data, courseId: c.id, userId: u.id } });
      // free enrollments use their code now; paid ones when the payment settles
      if (priced.discount && status === 'active') await takeDiscountUse(tx, priced.discount.id);
      return row;
    });
    if (status === 'active') return { enrollment: await this.summary(e.id) };
    const p = await this.payments.start(u.id, priced.amount, 'course', `دوره: ${c.titleFa}`.slice(0, 250));
    await this.prisma.enrollment.update({ where: { id: e.id }, data: { paymentId: p.paymentId } });
    return { enrollment: await this.summary(e.id), payUrl: p.payUrl };
  }

  /** Retry payment for a pending enrollment. */
  async pay(u: AuthUser, enrollmentId: bigint) {
    const e = await this.prisma.enrollment.findFirst({ where: { id: enrollmentId, userId: u.id }, include: { course: true } });
    if (!e) throw notFound();
    if (e.status !== 'pending_payment') throw badRequest('not_pending', 'این ثبت‌نام منتظر پرداخت نیست');
    if (!OPEN.includes(e.course.status) && !(await this.prisma.course.count({ where: { id: e.courseId, ...PRESELLING } })))
      throw badRequest('course_closed', 'دوره دیگر ارائه نمی‌شود');
    if (e.discountCodeId) {
      const d = await this.prisma.discountCode.findUnique({ where: { id: e.discountCodeId }, select: { maxUses: true, usedCount: true } });
      if (d && d.maxUses !== null && d.usedCount >= d.maxUses) throw badRequest('discount_used_up', 'ظرفیت کد تخفیفِ این ثبت‌نام پر شده است؛ دوباره ثبت‌نام کنید');
    }
    if (e.paymentId)
      await this.prisma.payment.updateMany({ where: { id: e.paymentId, status: 'pending' }, data: { status: 'failed', failureReason: 'replaced by a new attempt' } });
    const p = await this.payments.start(u.id, e.amount, 'course', `دوره: ${e.course.titleFa}`.slice(0, 250));
    await this.prisma.enrollment.update({ where: { id: e.id }, data: { paymentId: p.paymentId } });
    return p;
  }

  /**
   * Before verify. A course has no seat limit, but its discount code may: the code is only counted when a payment
   * settles, so many people could start paying with the last use. Under a lock on the code, only payments that
   * still fit are verified; the rest stay unverified and the gateway returns the money.
   */
  private async canAccept(tx: Tx, paymentId: bigint) {
    const e = await tx.enrollment.findFirst({ where: { paymentId }, select: { status: true, discountCodeId: true } });
    if (!e) return { ok: false as const, reason: 'no_enrollment', message: 'ثبت‌نام پیدا نشد' };
    if (e.status === 'active' || !e.discountCodeId) return { ok: true as const };
    if (!(await discountHasRoom(tx, e.discountCodeId)))
      return { ok: false as const, reason: 'discount_used_up', message: 'ظرفیت کد تخفیف پیش از پرداخت شما پر شد؛ مبلغ به حسابتان برمی‌گردد' };
    return { ok: true as const };
  }

  private async onPaid(tx: Tx, paymentId: bigint, after: AfterCommit) {
    const e = await tx.enrollment.findFirst({
      where: { paymentId },
      include: { course: { select: { slug: true, titleFa: true } }, user: { select: { phone: true } }, payment: true },
    });
    if (!e) throw new Error(`payment ${paymentId} has no enrollment`);
    if (e.status !== 'active') {
      await tx.enrollment.update({ where: { id: e.id }, data: { status: 'active', enrolledAt: new Date() } });
      if (e.discountCodeId) await tx.$executeRaw`UPDATE discount_codes SET used_count = LEAST(used_count + 1, COALESCE(max_uses, used_count + 1)) WHERE id = ${e.discountCodeId}`;
      // read under a share lock: publishing the course (an UPDATE of this row) waits for this payment to commit, so
      // firstPublished sees these shares and starts their window (a pre-sale's shares can't be left held forever)
      const [{ status }] = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM courses WHERE id = ${e.courseId} FOR SHARE`;
      await this.createEarnings(tx, e.id, e.courseId, paymentId, e.amount, e.payment!.paidAt ?? new Date(), OPEN.includes(status));
      const phone = e.user.phone;
      const text = OPEN.includes(status)
        ? `ثبت‌نام شما در دورهٔ «${e.course.titleFa}» انجام شد. از پنل کاربری › دوره‌ها شروع کنید.`
        : `پیش‌خرید دورهٔ «${e.course.titleFa}» انجام شد. روز انتشار دوره پیامک می‌گیرید؛ تا آن روز هر وقت خواستید می‌توانید از صفحهٔ دوره درخواست بازپرداخت کامل بدهید.`;
      after.add(() => this.sms.notify(phone, text));
    }
    return { redirectPath: `/courses/${e.course.slug}` };
  }

  /**
   * Instructor shares of a sale; payable after EARNINGS_HOLD_DAYS (the refund window). A pre-sale's are held until
   * the course is published (CoursesService.firstPublished starts the window then).
   */
  private async createEarnings(tx: Tx, enrollmentId: bigint, courseId: bigint, paymentId: bigint, sale: bigint, paidAt: Date, published: boolean) {
    const ins = await tx.courseInstructor.findMany({ where: { courseId, revenueSharePercent: { gt: 0 } } });
    const availableAt = published ? new Date(paidAt.getTime() + this.cfg.get('EARNINGS_HOLD_DAYS') * 86_400_000) : HELD_UNTIL_PUBLISHED;
    for (const i of ins) {
      await tx.instructorEarning.upsert({
        // per payment: buying again after a refund is a new sale with its own share
        where: { paymentId_speakerId_kind: { paymentId, speakerId: i.speakerId, kind: 'sale' } },
        create: {
          speakerId: i.speakerId,
          courseId,
          enrollmentId,
          paymentId,
          saleAmount: sale,
          sharePercent: i.revenueSharePercent!,
          amount: (sale * BigInt(i.revenueSharePercent!)) / 100n,
          availableAt,
        },
        update: {},
      });
    }
  }

  private async onRefunded(tx: Tx, paymentId: bigint, actorId: bigint) {
    const e = await tx.enrollment.findFirst({ where: { paymentId } });
    if (!e) return;
    await tx.enrollment.update({ where: { id: e.id }, data: { status: 'refunded' } });
    // not yet paid → reversed. One sitting on a draft payout turns into a clawback if that payout is then marked
    // paid (the money went out anyway), and simply leaves it if the draft is cancelled.
    // (only this payment's shares: an earlier purchase that was refunded before has its own lines)
    const r = await tx.instructorEarning.updateMany({ where: { paymentId, kind: 'sale', status: { in: ['pending', 'available'] } }, data: { status: 'reversed' } });
    // already paid out → a negative "clawback" line, netted against the instructor's next payout
    const paid = await tx.instructorEarning.findMany({ where: { paymentId, kind: 'sale', status: 'paid' } });
    for (const x of paid) {
      await tx.instructorEarning.upsert({
        where: { paymentId_speakerId_kind: { paymentId, speakerId: x.speakerId, kind: 'clawback' } },
        create: {
          speakerId: x.speakerId,
          courseId: x.courseId,
          enrollmentId: e.id,
          paymentId: x.paymentId,
          kind: 'clawback',
          saleAmount: x.saleAmount,
          sharePercent: x.sharePercent,
          amount: -x.amount,
          status: 'available',
          availableAt: new Date(),
        },
        update: {},
      });
    }
    const paidOut = paid.length;
    await tx.certificate.updateMany({ where: { courseId: e.courseId, userId: e.userId, revokedAt: null }, data: { revokedAt: new Date(), revokeReason: 'بازگشت وجه دوره' } });
    await this.audit.log({ actorId, action: 'enrollment.refund', entityType: 'enrollments', entityId: e.id, details: { earningsReversed: r.count, clawbacks: paidOut } }, tx);
  }

  /**
   * A buyer of a pre-sale asks for a full refund before the course is published. Finance sees the request on the
   * payments page and refunds it there (which ends the enrollment and reverses the held shares).
   */
  async requestRefund(u: AuthUser, slug: string, note?: string) {
    const e = await this.prisma.enrollment.findFirst({
      where: { userId: u.id, status: 'active', course: { slug } },
      include: { course: { select: { status: true } }, payment: { select: { status: true } } },
    });
    if (!e) throw notFound('not_enrolled', 'در این دوره ثبت‌نام نکرده‌اید');
    if (OPEN.includes(e.course.status)) throw badRequest('already_published', 'دوره منتشر شده است؛ برای بازپرداخت با پشتیبانی تماس بگیرید');
    if (e.amount === 0n || e.payment?.status !== 'paid') throw badRequest('nothing_paid', 'برای این ثبت‌نام پرداختی انجام نشده است');
    if (!e.refundRequestedAt) {
      await this.prisma.enrollment.update({ where: { id: e.id }, data: { refundRequestedAt: new Date(), refundRequestNote: note ?? null } });
      await this.audit.log({ actorId: u.id, action: 'enrollment.refund_request', entityType: 'enrollments', entityId: e.id });
    }
    return { refundRequested: true };
  }

  /** Changed their mind: keep the course after all (while finance hasn't refunded it yet). */
  async cancelRefundRequest(u: AuthUser, slug: string) {
    const e = await this.prisma.enrollment.findFirst({ where: { userId: u.id, status: 'active', course: { slug } } });
    if (!e) throw notFound('not_enrolled', 'در این دوره ثبت‌نام نکرده‌اید');
    if (e.refundRequestedAt) {
      await this.prisma.enrollment.update({ where: { id: e.id }, data: { refundRequestedAt: null, refundRequestNote: null } });
      await this.audit.log({ actorId: u.id, action: 'enrollment.refund_request_cancel', entityType: 'enrollments', entityId: e.id });
    }
    return { refundRequested: false };
  }

  private async active(userId: bigint, slug: string) {
    const e = await this.prisma.enrollment.findFirst({ where: { userId, status: 'active', course: { slug, status: { in: OPEN } } }, include: { course: true } });
    if (!e) throw forbidden('not_enrolled', 'در این دوره ثبت‌نام نکرده‌اید');
    return e;
  }

  async summary(enrollmentId: bigint) {
    return this.prisma.enrollment.findUniqueOrThrow({
      where: { id: enrollmentId },
      select: {
        id: true,
        status: true,
        amount: true,
        enrolledAt: true,
        videosCompletedAt: true,
        completedAt: true,
        refundRequestedAt: true,
        course: { select: { id: true, slug: true, titleFa: true, titleEn: true, coverUrl: true } },
        payment: { select: { id: true, status: true, refId: true } },
      },
    });
  }

  /** My courses with progress %. */
  async listMine(userId: bigint) {
    const rows = await this.prisma.enrollment.findMany({
      where: { userId, status: { in: ['active', 'pending_payment'] } },
      orderBy: { enrolledAt: 'desc' },
      select: {
        id: true,
        status: true,
        amount: true,
        enrolledAt: true,
        completedAt: true,
        videosCompletedAt: true,
        refundRequestedAt: true,
        course: {
          select: {
            id: true,
            slug: true,
            titleFa: true,
            titleEn: true,
            coverUrl: true,
            status: true,
            // a pre-sale before publishing: nothing to watch yet, shown with its promised day
            startsOn: true,
            hasCertificate: true,
            exam: { select: { isActive: true, maxAttempts: true } },
          },
        },
        payment: { select: { id: true, status: true, refId: true, paidAt: true } },
        examAttempts: { select: { submittedAt: true, passed: true, keyShownAt: true } },
        lessonProgresses: { where: { completedAt: { not: null } }, select: { lessonId: true } },
      },
    });
    const ids = rows.map((r) => r.course.id);
    const [lessons, certs] = await Promise.all([
      this.prisma.courseLesson.findMany({
        where: { videoStatus: 'ready', section: { courseId: { in: ids } } },
        orderBy: [{ section: { sortOrder: 'asc' } }, { sectionId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
        select: { id: true, titleFa: true, section: { select: { courseId: true } } },
      }),
      this.prisma.certificate.findMany({ where: { userId, courseId: { in: ids }, revokedAt: null }, select: { courseId: true, code: true } }),
    ]);
    return rows.map(({ lessonProgresses, examAttempts, course: { exam, ...course }, ...r }) => {
      const done = new Set(lessonProgresses.map((p) => p.lessonId.toString()));
      const mine = lessons.filter((l) => l.section.courseId === course.id);
      const total = mine.length;
      const doneCount = mine.filter((l) => done.has(l.id.toString())).length;
      const next = mine.find((l) => !done.has(l.id.toString()));
      const used = examAttempts.length;
      return {
        ...r,
        course,
        lessonsDone: doneCount,
        lessonsTotal: total,
        progressPercent: total ? Math.min(100, Math.floor((doneCount * 100) / total)) : 0,
        nextLesson: next ? { id: next.id, titleFa: next.titleFa } : null,
        exam: exam?.isActive
          ? {
              passed: examAttempts.some((a) => a.passed),
              open: examAttempts.some((a) => !a.submittedAt),
              attemptsLeft: examAttempts.some((a) => a.keyShownAt) ? 0 : Math.max(0, exam.maxAttempts - used),
              maxAttempts: exam.maxAttempts,
            }
          : null,
        certificate: certs.find((c) => c.courseId === course.id) ?? null,
      };
    });
  }

  /** The course player page: curriculum with my progress, attachments, exam state. */
  async mine(userId: bigint, slug: string) {
    const e = await this.active(userId, slug);
    const [sections, progress, exam, cert] = await Promise.all([
      this.prisma.courseSection.findMany({
        where: { courseId: e.courseId },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          titleFa: true,
          titleEn: true,
          courseLessons: {
            where: { videoStatus: 'ready' },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            select: {
              id: true,
              titleFa: true,
              titleEn: true,
              descriptionFa: true,
              descriptionEn: true,
              durationSeconds: true,
              lessonAttachments: { select: { id: true, title: true, sizeBytes: true } }, // the file itself: GET /me/attachments/:id
            },
          },
        },
      }),
      this.prisma.lessonProgress.findMany({ where: { enrollmentId: e.id }, select: { lessonId: true, lastPositionSeconds: true, watchedSeconds: true, completedAt: true } }),
      this.prisma.exam.findFirst({
        where: { courseId: e.courseId, isActive: true },
        select: { id: true, titleFa: true, titleEn: true, instructionsFa: true, passingScore: true, timeLimitMinutes: true, maxAttempts: true },
      }),
      this.prisma.certificate.findFirst({ where: { courseId: e.courseId, userId, revokedAt: null }, select: { code: true, pdfUrl: true, scorePercent: true } }),
    ]);
    const attempts = exam
      ? await this.prisma.examAttempt.findMany({
          where: { examId: exam.id, enrollmentId: e.id },
          orderBy: { attemptNumber: 'asc' },
          select: { id: true, attemptNumber: true, startedAt: true, deadlineAt: true, submittedAt: true, scorePercent: true, passed: true, keyShownAt: true },
        })
      : [];
    // a student who has seen the answer key has no attempts left, whatever the limit is now
    const keySeen = attempts.some((a) => a.keyShownAt);
    const byLesson = new Map(progress.map((p) => [p.lessonId.toString(), p]));
    return {
      enrollment: { id: e.id, enrolledAt: e.enrolledAt, videosCompletedAt: e.videosCompletedAt, completedAt: e.completedAt },
      course: { id: e.course.id, slug: e.course.slug, titleFa: e.course.titleFa, titleEn: e.course.titleEn, coverUrl: e.course.coverUrl, hasCertificate: e.course.hasCertificate },
      sections: sections.map((s) => ({
        id: s.id,
        titleFa: s.titleFa,
        titleEn: s.titleEn,
        lessons: s.courseLessons.map((l) => ({ ...l, progress: byLesson.get(l.id.toString()) ?? null })),
      })),
      exam: exam
        ? {
            ...exam,
            attempts: attempts.map(({ keyShownAt: _, ...a }) => a),
            attemptsLeft: keySeen ? 0 : Math.max(0, exam.maxAttempts - attempts.length),
            canStart: !!e.videosCompletedAt && !attempts.some((a) => a.passed) && attempts.length < exam.maxAttempts && !keySeen,
          }
        : null,
      certificate: cert,
    };
  }

  /** Signed playback link. Free-preview lessons: anyone (even logged out). Others: active enrollment. */
  /**
   * A lesson's video link. A signed-in viewer gets a playback session (PlaybackService): a student's new playback ends
   * their other open one (one stream at a time), the links stop when it ends, and the watermark shows who and which.
   */
  async play(viewer: AuthUser | undefined, lessonId: bigint, ip: string | null, userAgent: string | null = null) {
    const l = await this.prisma.courseLesson.findUnique({
      where: { id: lessonId },
      include: { section: { select: { course: { select: { id: true, slug: true, status: true } } } } },
    });
    if (!l || l.videoStatus !== 'ready' || !l.videoAssetId) throw notFound('lesson_not_found', 'درس پیدا نشد');
    const c = l.section.course;
    let resume = 0;
    // the course's own instructors and course admins check uploaded videos before anyone enrolls (nothing is tracked)
    const teaches = !!viewer && (this.access.isAdmin(viewer) || (await this.access.isInstructor(viewer, c.id)));
    if (!(l.isFreePreview && c.status === 'published') && !teaches) {
      if (!viewer) throw forbidden('not_enrolled', 'برای دیدن این درس در دوره ثبت‌نام کنید');
      const e = await this.prisma.enrollment.findFirst({ where: { courseId: c.id, userId: viewer.id, status: 'active' } });
      if (!e || !OPEN.includes(c.status)) throw forbidden('not_enrolled', 'برای دیدن این درس در دوره ثبت‌نام کنید');
      resume =
        (await this.prisma.lessonProgress.findUnique({ where: { enrollmentId_lessonId: { enrollmentId: e.id, lessonId } }, select: { lastPositionSeconds: true } }))
          ?.lastPositionSeconds ?? 0;
    }
    // an account an admin shut out (shared / resold): no paid lessons, even with an enrollment
    if (viewer && !teaches && !l.isFreePreview && (await this.playback.isBlocked(viewer.id))) throw forbidden('playback_blocked', BLOCKED_MESSAGE);
    let session: { id: string; code: string } | null = null;
    let watermark: { name: string; phone: string } | null = null;
    if (viewer) {
      // one stream at a time binds students on paid lessons; free previews and the course's staff aren't limited
      const id = await this.playback.start({ userId: viewer.id, lessonId, courseId: c.id, authSessionId: viewer.sessionId, limited: !teaches && !l.isFreePreview, ip, userAgent });
      session = { id, code: PlaybackService.code(id) };
      const u = await this.prisma.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { firstNameFa: true, lastNameFa: true, phone: true } });
      watermark = { name: `${u.firstNameFa} ${u.lastNameFa}`.trim(), phone: maskPhone(u.phone) };
    }
    const p = await this.vod.playback(l.videoAssetId, session?.id ?? null, ip);
    return { ...p, durationSeconds: l.durationSeconds, resumeAt: resume, session, watermark };
  }

  /**
   * Player heartbeat (every ~15s). watched_seconds only grows by real elapsed time since the last report,
   * so dragging the seek bar to the end doesn't complete a lesson.
   */
  async progress(userId: bigint, lessonId: bigint, d: ProgressDto) {
    const l = await this.prisma.courseLesson.findUnique({ where: { id: lessonId }, include: { section: { select: { courseId: true } } } });
    if (!l || l.videoStatus !== 'ready') throw notFound('lesson_not_found', 'درس پیدا نشد');
    // the heartbeat of a playback that another device took over: refused (the player stops and says why)
    if (d.sessionId) await this.playback.heartbeat(userId, d.sessionId, lessonId);
    const e = await this.prisma.enrollment.findFirst({ where: { courseId: l.section.courseId, userId, status: 'active' }, include: { course: { select: { slug: true } } } });
    if (!e) throw forbidden('not_enrolled', 'در این دوره ثبت‌نام نکرده‌اید');
    const cur = await this.prisma.lessonProgress.findUnique({ where: { enrollmentId_lessonId: { enrollmentId: e.id, lessonId } } });
    const elapsed = cur ? Math.ceil((Date.now() - cur.updatedAt.getTime()) / 1000) + 5 : 60;
    const add = Math.max(0, Math.min(d.watchedDelta ?? 0, elapsed));
    const duration = l.durationSeconds ?? 0;
    const watched = Math.min((cur?.watchedSeconds ?? 0) + add, duration || Number.MAX_SAFE_INTEGER);
    const position = duration ? Math.min(d.positionSeconds, duration) : d.positionSeconds;
    const done = cur?.completedAt ?? (duration > 0 && watched >= duration * DONE_RATIO ? new Date() : null);
    const row = await this.prisma.lessonProgress.upsert({
      where: { enrollmentId_lessonId: { enrollmentId: e.id, lessonId } },
      create: { enrollmentId: e.id, lessonId, watchedSeconds: watched, lastPositionSeconds: position, completedAt: done },
      update: { watchedSeconds: watched, lastPositionSeconds: position, completedAt: done, updatedAt: new Date() },
    });
    const newlyDone = !!done && !cur?.completedAt;
    // also on a lesson finished before: the course may have become complete without a new lesson (a lesson whose
    // length was unknown stopped holding it up, a lesson was removed)
    if (newlyDone || (done && !e.videosCompletedAt)) await this.checkCompletion(e.id);
    return { watchedSeconds: row.watchedSeconds, completed: !!row.completedAt, justCompleted: newlyDone };
  }

  /**
   * All ready lessons watched → videos_completed_at; with no active exam that also completes the course. A lesson whose
   * video length is unknown can't be watched "to the end", so it doesn't hold the course up (the panel asks the course's
   * editors to enter the length; from then on it counts).
   */
  async checkCompletion(enrollmentId: bigint) {
    const e = await this.prisma.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } });
    const counted = { videoStatus: 'ready', durationSeconds: { gt: 0 } } as const;
    const total = await this.prisma.courseLesson.count({ where: { section: { courseId: e.courseId }, ...counted } });
    const done = await this.prisma.lessonProgress.count({ where: { enrollmentId, completedAt: { not: null }, lesson: counted } });
    if (!total || done < total || e.videosCompletedAt) return;
    // two lessons finishing at the same moment (two tabs): only one of them moves on
    const r = await this.prisma.enrollment.updateMany({ where: { id: enrollmentId, videosCompletedAt: null }, data: { videosCompletedAt: new Date() } });
    if (!r.count) return;
    const exam = await this.prisma.exam.findFirst({ where: { courseId: e.courseId, isActive: true } });
    if (!exam) await this.complete(enrollmentId, null, null);
  }

  /** Course finished: completed_at + completion certificate (if the course gives one). */
  async complete(enrollmentId: bigint, attemptId: bigint | null, score: number | null) {
    const e = await this.prisma.enrollment.findUniqueOrThrow({ where: { id: enrollmentId }, include: { course: true, user: { select: { phone: true } } } });
    if (e.completedAt) return;
    // conditional: finishing twice at once (the last lesson and the exam, two tabs) gives one certificate and one SMS
    const r = await this.prisma.enrollment.updateMany({ where: { id: enrollmentId, completedAt: null }, data: { completedAt: new Date() } });
    if (!r.count) return;
    if (e.course.hasCertificate) await this.certs.issueForCourse(e.userId, e.course, attemptId, score);
    await this.sms.notify(e.user.phone, `تبریک! دورهٔ «${e.course.titleFa}» را به پایان رساندید.${e.course.hasCertificate ? ' گواهی شما در پنل کاربری است.' : ''}`);
  }
}

/** 09123456789 → 0912•••6789: enough to recognise in a recording, not the whole number on screen. */
export function maskPhone(phone: string) {
  const d = phone.replace(/\D/g, '');
  return d.length >= 8 ? `${d.slice(0, 4)}•••${d.slice(-4)}` : '•••';
}
