import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CourseAccess } from './course-access';
import { AnswersDto, ExamDto, QuestionDto } from './courses.dto';
import { EnrollmentsService } from './enrollments.service';

const GRACE_MS = 30_000; // answers sent this soon after the deadline still count (slow networks)

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

@Injectable()
export class ExamsService {
  constructor(
    private prisma: PrismaService,
    private access: CourseAccess,
    private enrollments: EnrollmentsService,
    private audit: AuditService,
  ) {}

  // ───────── authoring ─────────
  /** The exam with its questions; each question says how often it was answered in submitted attempts and how often right. */
  async getForCourse(u: AuthUser, courseId: bigint) {
    await this.access.assertEdit(u, courseId, 'exams.manage_own');
    const e = await this.prisma.exam.findUnique({
      where: { courseId },
      include: {
        examQuestions: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          include: { examOptions: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }, _count: { select: { examAnswers: true } } },
        },
      },
    });
    if (!e) return null;
    const ids = e.examQuestions.map((q) => q.id);
    const graded = { questionId: { in: ids }, attempt: { submittedAt: { not: null } } };
    const [answered, right] = await Promise.all([
      this.prisma.examAnswer.groupBy({ by: ['questionId'], where: graded, _count: { _all: true } }),
      this.prisma.examAnswer.groupBy({ by: ['questionId'], where: { ...graded, option: { isCorrect: true } }, _count: { _all: true } }),
    ]);
    return {
      ...e,
      examQuestions: e.examQuestions.map((q) => ({
        ...q,
        stats: { answered: answered.find((a) => a.questionId === q.id)?._count._all ?? 0, correct: right.find((a) => a.questionId === q.id)?._count._all ?? 0 },
      })),
    };
  }

  async upsert(u: AuthUser, courseId: bigint, d: ExamDto) {
    await this.access.assertEdit(u, courseId, 'exams.manage_own');
    const data = {
      titleFa: d.titleFa,
      titleEn: d.titleEn ?? null,
      instructionsFa: d.instructionsFa ?? null,
      instructionsEn: d.instructionsEn ?? null,
      passingScore: d.passingScore ?? 70,
      timeLimitMinutes: d.timeLimitMinutes ?? null,
      maxAttempts: d.maxAttempts ?? 3,
      questionsPerAttempt: d.questionsPerAttempt ?? null,
      shuffleOptions: d.shuffleOptions ?? true,
      isActive: d.isActive ?? true,
    };
    const e = await this.prisma.exam.upsert({ where: { courseId }, create: { ...data, courseId }, update: data });
    await this.audit.log({ actorId: u.id, action: 'exam.save', entityType: 'exams', entityId: e.id });
    return e;
  }

  private async examCourse(u: AuthUser, examId: bigint) {
    const e = await this.prisma.exam.findUnique({ where: { id: examId } });
    if (!e) throw notFound('exam_not_found', 'آزمون پیدا نشد');
    await this.access.assertEdit(u, e.courseId, 'exams.manage_own');
    return e;
  }

  /** Every question is single-answer: 2–10 options, exactly one of them right (also a unique index in the DB). */
  private checkOptions(d: QuestionDto) {
    if (d.options.length < 2) throw badRequest('options_count', 'حداقل دو گزینه لازم است');
    if (d.options.filter((o) => o.isCorrect).length !== 1) throw badRequest('options_correct', 'هر سؤال دقیقاً یک گزینهٔ درست دارد');
    const ids = d.options.filter((o) => o.id).map((o) => o.id!.toString());
    if (new Set(ids).size !== ids.length) throw badRequest('bad_option', 'گزینهٔ تکراری');
  }

  async addQuestion(u: AuthUser, examId: bigint, d: QuestionDto) {
    await this.examCourse(u, examId);
    this.checkOptions(d);
    const last = await this.prisma.examQuestion.aggregate({ where: { examId }, _max: { sortOrder: true } });
    return this.prisma.examQuestion.create({
      data: {
        examId,
        bodyFa: d.bodyFa,
        bodyEn: d.bodyEn ?? null,
        explanationFa: d.explanationFa ?? null,
        explanationEn: d.explanationEn ?? null,
        imageUrl: d.imageUrl ?? null,
        points: d.points ?? 1,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
        examOptions: { create: d.options.map((o, i) => ({ bodyFa: o.bodyFa, bodyEn: o.bodyEn ?? null, isCorrect: o.isCorrect, sortOrder: i })) },
      },
      include: { examOptions: true },
    });
  }

  /** Once a question has been answered, its options can be edited (by id) but not added or removed. */
  async updateQuestion(u: AuthUser, questionId: bigint, d: QuestionDto) {
    const q = await this.prisma.examQuestion.findUnique({ where: { id: questionId }, include: { examOptions: true, _count: { select: { examAnswers: true } } } });
    if (!q) throw notFound();
    await this.examCourse(u, q.examId);
    this.checkOptions(d);
    const answered = q._count.examAnswers > 0;
    for (const o of d.options) if (o.id && !q.examOptions.some((x) => x.id === o.id)) throw badRequest('bad_option', 'گزینه متعلق به این سؤال نیست');
    if (answered && (d.options.length !== q.examOptions.length || d.options.some((o) => !o.id)))
      throw badRequest('question_answered', 'این سؤال پاسخ داده شده است؛ فقط متن و درستی گزینه‌ها قابل تغییر است');
    await this.prisma.$transaction(async (tx) => {
      await tx.examQuestion.update({
        where: { id: questionId },
        data: {
          bodyFa: d.bodyFa,
          bodyEn: d.bodyEn ?? null,
          explanationFa: d.explanationFa ?? null,
          explanationEn: d.explanationEn ?? null,
          imageUrl: d.imageUrl ?? null,
          points: d.points ?? q.points,
        },
      });
      const keep = new Set(d.options.filter((o) => o.id).map((o) => o.id!.toString()));
      await tx.examOption.deleteMany({ where: { questionId, id: { notIn: [...keep].map(BigInt) } } });
      // clear first so moving the right answer never trips the one-correct-option unique index mid-way
      await tx.examOption.updateMany({ where: { questionId }, data: { isCorrect: false } });
      for (const [i, o] of d.options.entries()) {
        const data = { bodyFa: o.bodyFa, bodyEn: o.bodyEn ?? null, isCorrect: o.isCorrect, sortOrder: i };
        if (o.id) await tx.examOption.update({ where: { id: o.id }, data });
        else await tx.examOption.create({ data: { ...data, questionId } });
      }
    });
    return this.prisma.examQuestion.findUniqueOrThrow({ where: { id: questionId }, include: { examOptions: { orderBy: { sortOrder: 'asc' } } } });
  }

  async removeQuestion(u: AuthUser, questionId: bigint) {
    const q = await this.prisma.examQuestion.findUnique({ where: { id: questionId }, include: { _count: { select: { examAttemptQuestions: true } } } });
    if (!q) throw notFound();
    await this.examCourse(u, q.examId);
    if (q._count.examAttemptQuestions) throw badRequest('question_used', 'این سؤال در آزمون‌های قبلی آمده و حذف نمی‌شود');
    await this.prisma.$transaction([this.prisma.examOption.deleteMany({ where: { questionId } }), this.prisma.examQuestion.delete({ where: { id: questionId } })]);
    return { ok: true };
  }

  // ───────── taking the exam ─────────
  private async myEnrollment(userId: bigint, slug: string) {
    const e = await this.prisma.enrollment.findFirst({ where: { userId, status: 'active', course: { slug, status: { in: ['published', 'archived'] } } } });
    if (!e) throw forbidden('not_enrolled', 'در این دوره ثبت‌نام نکرده‌اید');
    return e;
  }

  /** Starts an attempt (or returns the open one). Needs all videos watched; random subset if configured. */
  async start(userId: bigint, slug: string) {
    const e = await this.myEnrollment(userId, slug);
    const exam = await this.prisma.exam.findFirst({ where: { courseId: e.courseId, isActive: true }, include: { examQuestions: { select: { id: true } } } });
    if (!exam) throw notFound('exam_not_found', 'این دوره آزمون ندارد');
    if (!e.videosCompletedAt) throw badRequest('videos_first', 'اول همهٔ درس‌ها را ببینید');
    await this.closeExpired(e.id);
    const attempts = await this.prisma.examAttempt.findMany({ where: { examId: exam.id, enrollmentId: e.id }, orderBy: { attemptNumber: 'asc' } });
    const open = attempts.find((a) => !a.submittedAt);
    if (open) return this.view(userId, open.id);
    if (attempts.some((a) => a.passed)) throw conflict('already_passed', 'این آزمون را قبول شده‌اید');
    if (attempts.length >= exam.maxAttempts) throw badRequest('no_attempts_left', 'فرصت‌های آزمون تمام شده است');
    // the limit was raised after this student had seen the answers: a new attempt would be taken with them in hand
    if (attempts.some((a) => a.keyShownAt)) throw badRequest('answers_seen', 'پاسخ‌های درست آزمون را دیده‌اید؛ فرصت تازه‌ای ندارید');
    if (!exam.examQuestions.length) throw badRequest('exam_empty', 'آزمون هنوز سؤالی ندارد');
    const picked = shuffle(exam.examQuestions).slice(0, exam.questionsPerAttempt ?? exam.examQuestions.length);
    const now = new Date();
    const a = await this.prisma.examAttempt
      .create({
        data: {
          examId: exam.id,
          enrollmentId: e.id,
          attemptNumber: attempts.length + 1,
          startedAt: now,
          deadlineAt: exam.timeLimitMinutes ? new Date(now.getTime() + exam.timeLimitMinutes * 60_000) : null,
          examAttemptQuestions: { create: picked.map((q, i) => ({ questionId: q.id, sortOrder: i })) },
        },
      })
      .catch(async (err: unknown) => {
        // «start» pressed twice at once: the other request made this attempt; both get the same one
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
        return this.prisma.examAttempt.findFirstOrThrow({ where: { enrollmentId: e.id, attemptNumber: attempts.length + 1 } });
      });
    return this.view(userId, a.id);
  }

  private async load(userId: bigint, attemptId: bigint) {
    const a = await this.prisma.examAttempt.findUnique({ where: { id: attemptId }, include: { enrollment: true, exam: true } });
    if (!a || a.enrollment.userId !== userId) throw notFound('attempt_not_found', 'آزمون پیدا نشد');
    return a;
  }

  /** Autosave: replaces the answers of the given questions. */
  async save(userId: bigint, attemptId: bigint, d: AnswersDto) {
    const a = await this.load(userId, attemptId);
    if (a.submittedAt) throw badRequest('attempt_submitted', 'این آزمون ثبت نهایی شده است');
    if (a.deadlineAt && Date.now() > a.deadlineAt.getTime() + GRACE_MS) {
      await this.grade(a.id);
      throw badRequest('time_up', 'زمان آزمون تمام شد؛ پاسخ‌های ذخیره‌شده تصحیح شد');
    }
    const qs = await this.prisma.examAttemptQuestion.findMany({
      where: { attemptId },
      select: { questionId: true, question: { select: { examOptions: { select: { id: true } } } } },
    });
    const byQ = new Map(qs.map((q) => [q.questionId.toString(), q.question]));
    const seen = new Set<string>();
    const rows: { attemptId: bigint; questionId: bigint; optionId: bigint }[] = [];
    for (const ans of d.answers) {
      const q = byQ.get(ans.questionId.toString());
      if (!q) throw badRequest('bad_question', 'سؤال در این آزمون نیست');
      if (seen.has(ans.questionId.toString())) throw badRequest('duplicate_question', 'برای هر سؤال فقط یک جواب');
      seen.add(ans.questionId.toString());
      if (ans.optionId === null) continue; // cleared
      if (!q.examOptions.some((o) => o.id === ans.optionId)) throw badRequest('bad_option', 'گزینه متعلق به این سؤال نیست');
      rows.push({ attemptId, questionId: ans.questionId, optionId: ans.optionId });
    }
    await this.prisma.$transaction([
      this.prisma.examAnswer.deleteMany({ where: { attemptId, questionId: { in: d.answers.map((x) => x.questionId) } } }),
      this.prisma.examAnswer.createMany({ data: rows }),
    ]);
    return { saved: d.answers.length };
  }

  async submit(userId: bigint, attemptId: bigint) {
    const a = await this.load(userId, attemptId);
    if (!a.submittedAt) await this.grade(a.id);
    return this.view(userId, attemptId);
  }

  /** A question's points are earned when its one right option was picked. */
  private async grade(attemptId: bigint) {
    const a = await this.prisma.examAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      include: {
        exam: true,
        examAnswers: true,
        examAttemptQuestions: { include: { question: { include: { examOptions: { where: { isCorrect: true }, select: { id: true } } } } } },
      },
    });
    if (a.submittedAt) return;
    let total = 0;
    let earned = 0;
    for (const aq of a.examAttemptQuestions) {
      total += aq.question.points;
      const picked = a.examAnswers.find((x) => x.questionId === aq.questionId)?.optionId;
      if (picked !== undefined && aq.question.examOptions.some((o) => o.id === picked)) earned += aq.question.points;
    }
    const score = total ? Math.floor((earned * 100) / total) : 0;
    const passed = score >= a.exam.passingScore;
    const r = await this.prisma.examAttempt.updateMany({ where: { id: attemptId, submittedAt: null }, data: { submittedAt: new Date(), scorePercent: score, passed } });
    if (r.count && passed) await this.enrollments.complete(a.enrollmentId, a.id, score);
  }

  /** Attempts left open past their deadline are graded with what was saved. */
  private async closeExpired(enrollmentId: bigint) {
    const open = await this.prisma.examAttempt.findMany({ where: { enrollmentId, submittedAt: null, deadlineAt: { lt: new Date(Date.now() - GRACE_MS) } }, select: { id: true } });
    for (const a of open) await this.grade(a.id);
  }

  /**
   * Before submit: questions + my picks (no answers). After submit: the score. The answer key (right options and
   * explanations) only once the exam is over for this student — passed, or no attempts left. Showing it after a
   * failed attempt would hand the next attempt its answers, and the certificate would mean nothing.
   */
  async view(userId: bigint, attemptId: bigint) {
    let a = await this.load(userId, attemptId);
    if (!a.submittedAt && a.deadlineAt && Date.now() > a.deadlineAt.getTime() + GRACE_MS) {
      await this.grade(a.id);
      a = await this.load(userId, attemptId);
    }
    const done = !!a.submittedAt;
    const mine = done ? await this.prisma.examAttempt.findMany({ where: { examId: a.examId, enrollmentId: a.enrollmentId }, select: { keyShownAt: true } }) : [];
    const review = done && (!!a.passed || mine.length >= a.exam.maxAttempts || mine.some((x) => x.keyShownAt));
    // remembered: raising the attempt limit later doesn't turn this student back into one who hasn't seen the answers
    if (review && !a.passed && !mine.some((x) => x.keyShownAt)) await this.prisma.examAttempt.update({ where: { id: a.id }, data: { keyShownAt: new Date() } });
    const qs = await this.prisma.examAttemptQuestion.findMany({
      where: { attemptId },
      orderBy: { sortOrder: 'asc' },
      select: {
        question: {
          select: {
            id: true,
            bodyFa: true,
            bodyEn: true,
            imageUrl: true,
            points: true,
            explanationFa: true,
            explanationEn: true,
            examOptions: { orderBy: { sortOrder: 'asc' }, select: { id: true, bodyFa: true, bodyEn: true, isCorrect: true } },
          },
        },
      },
    });
    const answers = await this.prisma.examAnswer.findMany({ where: { attemptId }, select: { questionId: true, optionId: true } });
    // a stable shuffle per attempt, so options don't jump around between page loads
    const order = (attemptKey: string, id: bigint) => Number(BigInt.asUintN(32, (BigInt(attemptKey) * 2654435761n) ^ (id * 40503n)));
    return {
      id: a.id,
      attemptNumber: a.attemptNumber,
      startedAt: a.startedAt,
      deadlineAt: a.deadlineAt,
      submittedAt: a.submittedAt,
      scorePercent: a.scorePercent,
      passed: a.passed,
      passingScore: a.exam.passingScore,
      reviewAvailable: review,
      questions: qs.map(({ question: q }) => {
        const opts = a.exam.shuffleOptions && !done ? [...q.examOptions].sort((x, y) => order(a.id.toString(), x.id) - order(a.id.toString(), y.id)) : q.examOptions;
        return {
          id: q.id,
          bodyFa: q.bodyFa,
          bodyEn: q.bodyEn,
          imageUrl: q.imageUrl,
          points: q.points,
          selected: answers.find((x) => x.questionId === q.id)?.optionId ?? null,
          options: opts.map((o) => ({ id: o.id, bodyFa: o.bodyFa, bodyEn: o.bodyEn, ...(review ? { isCorrect: o.isCorrect } : {}) })),
          ...(review ? { explanationFa: q.explanationFa, explanationEn: q.explanationEn } : {}),
        };
      }),
    };
  }
}
