import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { JobsService } from '../src/jobs/jobs.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { smsTo, login, makeApp } from './helpers';

let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, teacher: Agent, finance: Agent, s1: Agent, s2: Agent, s3: Agent;
const http = () => request(app.getHttpServer());
const meId = async (a: Agent) => (await a.get('/api/auth/me')).body.id as string;
const H = 3_600_000;
const at = (h: number) => new Date(Date.now() + h * H).toISOString();

/** Minimal MP4: ftyp + moov/mvhd saying `seconds` long (enough for the duration reader and the stream endpoint). */
function mp4(seconds: number) {
  const box = (type: string, body: Buffer) => {
    const h = Buffer.alloc(8);
    h.writeUInt32BE(8 + body.length);
    h.write(type, 4, 'ascii');
    return Buffer.concat([h, body]);
  };
  const mvhd = Buffer.alloc(100);
  mvhd.writeUInt32BE(1000, 12); // timescale
  mvhd.writeUInt32BE(seconds * 1000, 16); // duration
  return Buffer.concat([box('ftyp', Buffer.from('isom\0\0\0\0isomiso2mp41')), box('moov', box('mvhd', mvhd)), box('mdat', Buffer.alloc(4096, 7))]);
}
async function payVia(payUrl: string) {
  return http()
    .get(`/api/payments/callback?Authority=${payUrl.split('/').pop()}&Status=OK`)
    .expect(302);
}

let courseId: string;
let lessons: string[];
let speakerId: string;

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  teacher = await login(app, '09180000001', { firstNameFa: 'مریم', lastNameFa: 'کریمی', email: 'teacher@test.local' });
  finance = await login(app, '09180000002', { email: 'fin4@test.local' });
  s1 = await login(app, '09180000011', { firstNameFa: 'رضا', lastNameFa: 'نوری', email: 's1@test.local' });
  s2 = await login(app, '09180000012', { email: 's2@test.local' });
  s3 = await login(app, '09180000013', { email: 's3@test.local' });
  const sp = await admin.post('/api/admin/speakers').send({ fullNameFa: 'دکتر مریم کریمی' }).expect(201);
  speakerId = sp.body.id;
  await prisma.speaker.update({ where: { id: BigInt(speakerId) }, data: { userId: BigInt(await meId(teacher)) } });
  await admin
    .post(`/api/admin/users/${await meId(teacher)}/roles`)
    .send({ roleKey: 'instructor' })
    .expect(201);
  await admin
    .post(`/api/admin/users/${await meId(finance)}/roles`)
    .send({ roleKey: 'finance' })
    .expect(201);
});
afterAll(() => app.close());

describe('course authoring & review', () => {
  it('instructor creates a course (becomes its instructor) but cannot set the price', async () => {
    const r = await teacher
      .post('/api/admin/courses')
      .send({ titleFa: 'طراحی مدار چاپی با KiCad', titleEn: 'PCB Design with KiCad', price: '9000000', level: 'beginner' })
      .expect(201);
    courseId = r.body.id;
    expect(r.body.slug).toBe('pcb-design-with-kicad');
    expect(r.body.price).toBe('0');
    expect(r.body.courseInstructors[0].speaker.id).toBe(speakerId);
    await s1.post('/api/admin/courses').send({ titleFa: 'xxx yyy' }).expect(403);
  });

  it('curriculum: sections & lessons in order; a lesson can move between sections', async () => {
    const r = await teacher
      .put(`/api/admin/courses/${courseId}/curriculum`)
      .send({
        sections: [
          { titleFa: 'مقدمه', lessons: [{ titleFa: 'معرفی دوره', isFreePreview: true }, { titleFa: 'نصب KiCad' }] },
          { titleFa: 'شماتیک', lessons: [{ titleFa: 'رسم اولین شماتیک' }] },
        ],
      })
      .expect(200);
    const secs = r.body.courseSections;
    lessons = secs.flatMap((s: { courseLessons: { id: string }[] }) => s.courseLessons.map((l) => l.id));
    expect(lessons).toHaveLength(3);
    // move "نصب" into section 2
    const r2 = await teacher
      .put(`/api/admin/courses/${courseId}/curriculum`)
      .send({
        sections: [
          { id: secs[0].id, titleFa: 'مقدمه', lessons: [{ id: lessons[0], titleFa: 'معرفی دوره', isFreePreview: true }] },
          {
            id: secs[1].id,
            titleFa: 'شماتیک',
            lessons: [
              { id: lessons[1], titleFa: 'نصب KiCad' },
              { id: lessons[2], titleFa: 'رسم اولین شماتیک' },
            ],
          },
        ],
      })
      .expect(200);
    expect(r2.body.courseSections[1].courseLessons.map((l: { id: string }) => l.id)).toEqual([lessons[1], lessons[2]]);
    expect(JSON.stringify(r2.body)).not.toContain('videoAssetId');
  });

  it('video upload: MP4 only, duration read from the file', async () => {
    await teacher.post(`/api/admin/lessons/${lessons[0]}/video`).attach('file', Buffer.from('not a video at all'), 'x.mp4').expect(400);
    for (const [i, id] of lessons.entries()) {
      const r = await teacher
        .post(`/api/admin/lessons/${id}/video`)
        .attach('file', mp4(100 + i * 50), 'v.mp4')
        .expect(201);
      expect(r.body).toMatchObject({ videoStatus: 'ready', durationSeconds: 100 + i * 50 });
    }
    await s1.post(`/api/admin/lessons/${lessons[0]}/video`).attach('file', mp4(10), 'v.mp4').expect(403);
  });

  it('review: submit → changes requested (note) → resubmit → approved', async () => {
    await http().get('/api/courses/pcb-design-with-kicad').expect(404);
    await teacher.post(`/api/admin/courses/${courseId}/review`).send({ decision: 'approve' }).expect(403);
    await teacher.post(`/api/admin/courses/${courseId}/submit`).expect(200);
    await admin.post(`/api/admin/courses/${courseId}/review`).send({ decision: 'request_changes' }).expect(400);
    await admin.post(`/api/admin/courses/${courseId}/review`).send({ decision: 'request_changes', note: 'کاور اضافه شود' }).expect(200);
    expect((await teacher.get(`/api/admin/courses/${courseId}`)).body).toMatchObject({ status: 'changes_requested', reviewNote: 'کاور اضافه شود' });
    await teacher.post(`/api/admin/courses/${courseId}/submit`).expect(200);
    // admin sets price + instructor share, then approves
    const cur = (await admin.get(`/api/admin/courses/${courseId}`)).body;
    await admin
      .put(`/api/admin/courses/${courseId}`)
      .send({ titleFa: cur.titleFa, titleEn: cur.titleEn, level: 'beginner', price: '10000000', memberPrice: '8000000', listPrice: '12000000' })
      .expect(200);
    await admin
      .put(`/api/admin/courses/${courseId}/instructors`)
      .send({ items: [{ speakerId, revenueSharePercent: 120 }] })
      .expect(400);
    await admin
      .put(`/api/admin/courses/${courseId}/instructors`)
      .send({ items: [{ speakerId, canEdit: true, revenueSharePercent: 40 }] })
      .expect(200);
    await admin.post(`/api/admin/courses/${courseId}/review`).send({ decision: 'approve' }).expect(200);
    const pub = await http().get('/api/courses/pcb-design-with-kicad').expect(200);
    expect(pub.body).toMatchObject({ lessons: 3, seconds: 450, price: '10000000', listPrice: '12000000' });
    expect(pub.body.sections[0].lessons[0].isFreePreview).toBe(true);
    expect(JSON.stringify(pub.body)).not.toMatch(/videoAsset|local:/);
    expect((await http().get('/api/courses')).body.total).toBe(1);
    expect((await http().get('/api/search?q=KiCad')).body.courses).toHaveLength(1);
    // the admin list: counters per status and income; course stats only for admins
    const list = (await admin.get('/api/admin/courses').expect(200)).body;
    expect(list.counts.published).toBeGreaterThanOrEqual(1);
    expect(list.items.find((c: { id: string }) => c.id === courseId)).toMatchObject({ status: 'published', revenue: '0', students: 0 });
    expect((await admin.get(`/api/admin/courses/${courseId}/stats`).expect(200)).body).toEqual({ students: 0, refunded: 0, completed: 0, passed: 0, revenue: '0' });
    await teacher.get(`/api/admin/courses/${courseId}/stats`).expect(403);
  });

  it('exam authoring: option rules', async () => {
    await teacher.put(`/api/admin/courses/${courseId}/exam`).send({ titleFa: 'آزمون پایانی', passingScore: 60, maxAttempts: 2, timeLimitMinutes: 30 }).expect(200);
    const exam = (await teacher.get(`/api/admin/courses/${courseId}/exam`)).body;
    const q = (body: object) => teacher.post(`/api/admin/exams/${exam.id}/questions`).send(body);
    await q({
      bodyFa: 'سؤال بد',
      options: [
        { bodyFa: 'الف', isCorrect: true },
        { bodyFa: 'ب', isCorrect: true },
      ],
    }).expect(400); // two right options
    await q({
      bodyFa: 'بی‌جواب',
      options: [
        { bodyFa: 'الف', isCorrect: false },
        { bodyFa: 'ب', isCorrect: false },
      ],
    }).expect(400); // none right
    await q({ bodyFa: 'یک گزینه؟', options: [{ bodyFa: 'تنها', isCorrect: true }] }).expect(400);
    await q({
      questionType: 'multiple',
      bodyFa: 'نوع قدیمی',
      options: [
        { bodyFa: 'الف', isCorrect: true },
        { bodyFa: 'ب', isCorrect: false },
      ],
    }).expect(400); // field no longer exists
    await q({
      bodyFa: 'KiCad چیست؟',
      explanationFa: 'نرم‌افزار متن‌باز طراحی PCB',
      points: 2,
      options: [
        { bodyFa: 'نرم‌افزار طراحی PCB', isCorrect: true },
        { bodyFa: 'زبان برنامه‌نویسی', isCorrect: false },
      ],
    }).expect(201);
    const q2 = await q({
      bodyFa: 'لایهٔ مسی رویی در KiCad؟',
      options: [
        { bodyFa: 'B.Cu', isCorrect: true },
        { bodyFa: 'F.Cu', isCorrect: false },
        { bodyFa: 'Main.c', isCorrect: false },
      ],
    }).expect(201);
    // fix the answer key: moving the right option works (the DB allows only one right option per question)
    const o = q2.body.examOptions.sort((x: { sortOrder: number }, y: { sortOrder: number }) => x.sortOrder - y.sortOrder);
    const fixed = await teacher
      .put(`/api/admin/questions/${q2.body.id}`)
      .send({
        bodyFa: 'لایهٔ مسی رویی در KiCad؟',
        options: [
          { id: o[0].id, bodyFa: 'B.Cu', isCorrect: false },
          { id: o[1].id, bodyFa: 'F.Cu', isCorrect: true },
          { id: o[2].id, bodyFa: 'Main.c', isCorrect: false },
        ],
      })
      .expect(200);
    expect(fixed.body.examOptions.filter((x: { isCorrect: boolean }) => x.isCorrect).map((x: { bodyFa: string }) => x.bodyFa)).toEqual(['F.Cu']);
    await expect(prisma.examOption.update({ where: { id: BigInt(o[0].id) }, data: { isCorrect: true } })).rejects.toThrow(); // DB backs the rule up
  });
});

describe('enrollment, watching, exam, certificate', () => {
  it('free preview plays for anyone; other lessons need enrollment', async () => {
    const p = await http().get(`/api/lessons/${lessons[0]}/play`).expect(200);
    expect(p.body.kind).toBe('mp4');
    const stream = new URL(p.body.url).pathname;
    const r = await http().get(stream).set('Range', 'bytes=0-15').expect(206);
    expect(r.headers['content-range']).toMatch(/^bytes 0-15\/\d+$/);
    await http()
      .get(stream.slice(0, -4) + 'abcd')
      .expect(403); // tampered token
    await http().get(`/api/lessons/${lessons[1]}/play`).expect(403);
    await s1.get(`/api/lessons/${lessons[1]}/play`).expect(403);
  });

  it('paid enrollment with member price; instructor earning created; course appears in my courses', async () => {
    await prisma.membership.create({ data: { userId: BigInt(await meId(s1)), status: 'approved', termsAcceptedAt: new Date() } });
    const q = await s1.post('/api/courses/pcb-design-with-kicad/quote').send({}).expect(200);
    expect(q.body).toMatchObject({ isMember: true, amount: '8000000' });
    const r = await s1.post('/api/courses/pcb-design-with-kicad/enroll').send({}).expect(201);
    expect(r.body.enrollment.status).toBe('pending_payment');
    await s1.get(`/api/lessons/${lessons[1]}/play`).expect(403);
    const cb = await payVia(r.body.payUrl);
    expect(cb.headers.location).toContain('/courses/pcb-design-with-kicad?payment=success');
    await s1.post('/api/courses/pcb-design-with-kicad/enroll').send({}).expect(409);
    const earn = await prisma.instructorEarning.findFirstOrThrow({ where: { enrollmentId: BigInt(r.body.enrollment.id) } });
    expect([earn.saleAmount, earn.sharePercent, earn.amount, earn.status]).toEqual([8000000n, 40, 3200000n, 'pending']);
    const mine = await s1.get('/api/me/courses').expect(200);
    expect(mine.body[0]).toMatchObject({ status: 'active', lessonsTotal: 3, progressPercent: 0 });
    expect(mine.body[0]).toHaveProperty('payment'); // the payment-result page finds the enrollment by its payment
    expect(mine.body[0]).toMatchObject({ lessonsDone: 0, certificate: null, nextLesson: { id: lessons[0] } });
  });

  it('progress can only grow with real time; seeking to the end does not complete a lesson', async () => {
    const r = await s1.post(`/api/me/lessons/${lessons[0]}/progress`).send({ positionSeconds: 99, watchedDelta: 3600 }).expect(200);
    expect(r.body.completed).toBe(false);
    expect(r.body.watchedSeconds).toBeLessThanOrEqual(60);
    // pretend the user really watched them: move updated_at back in time, then report
    for (const l of lessons) {
      const len = (await prisma.courseLesson.findUniqueOrThrow({ where: { id: BigInt(l) } })).durationSeconds!;
      await s1.post(`/api/me/lessons/${l}/progress`).send({ positionSeconds: 5, watchedDelta: 5 }).expect(200);
      await prisma.lessonProgress.updateMany({ where: { lessonId: BigInt(l) }, data: { updatedAt: new Date(Date.now() - len * 1000) } });
      const done = await s1.post(`/api/me/lessons/${l}/progress`).send({ positionSeconds: len, watchedDelta: len }).expect(200);
      expect(done.body.completed).toBe(true);
    }
    const c = await s1.get('/api/me/courses/pcb-design-with-kicad').expect(200);
    expect(c.body.enrollment.videosCompletedAt).toBeTruthy();
    expect(c.body.enrollment.completedAt).toBeNull(); // exam still to go
    expect(c.body.exam).toMatchObject({ canStart: true, attemptsLeft: 2 });
    const resume = await s1.get(`/api/lessons/${lessons[1]}/play`).expect(200);
    expect(resume.body.resumeAt).toBe(150);
  });

  it('exam: no answers leaked, fail once, pass the second time → completion certificate with score', async () => {
    const a1 = await s1.post('/api/me/courses/pcb-design-with-kicad/exam/attempts').expect(201);
    expect(JSON.stringify(a1.body)).not.toMatch(/isCorrect|explanation/);
    expect(a1.body.questions).toHaveLength(2);
    expect((await s1.post('/api/me/courses/pcb-design-with-kicad/exam/attempts').expect(201)).body.id).toBe(a1.body.id); // open one is returned
    const db = await prisma.examOption.findMany({ where: { question: { exam: { courseId: BigInt(courseId) } } } });
    const right = (q: { id: string }) => db.filter((o) => o.questionId === BigInt(q.id) && o.isCorrect).map((o) => o.id.toString());
    const wrong = (q: { id: string }) => db.filter((o) => o.questionId === BigInt(q.id) && !o.isCorrect).map((o) => o.id.toString());
    const big = a1.body.questions.find((q: { points: number }) => q.points === 2); // KiCad question, 2 points
    const small = a1.body.questions.find((q: { points: number }) => q.points === 1);
    expect(a1.body.questions[0]).not.toHaveProperty('questionType');
    expect(big.selected).toBeNull();
    const put = (id: string, answers: object[]) => s1.put(`/api/me/exam-attempts/${id}/answers`).send({ answers });
    await put(a1.body.id, [{ questionId: big.id, optionIds: right(big) }]).expect(400); // old multi-pick shape is refused
    await put(a1.body.id, [
      { questionId: big.id, optionId: right(big)[0] },
      { questionId: big.id, optionId: wrong(big)[0] },
    ]).expect(400); // two answers for one question
    await put(a1.body.id, [{ questionId: big.id, optionId: right(small)[0] }]).expect(400); // option of another question
    await put(a1.body.id, [{ questionId: big.id, optionId: right(big)[0] }]).expect(200);
    await put(a1.body.id, [{ questionId: big.id, optionId: null }]).expect(200); // cleared again
    expect((await s1.get(`/api/me/exam-attempts/${a1.body.id}`).expect(200)).body.questions.find((q: { id: string }) => q.id === big.id).selected).toBeNull();
    await put(a1.body.id, [
      { questionId: big.id, optionId: wrong(big)[0] },
      { questionId: small.id, optionId: right(small)[0] },
    ]).expect(200);
    const r1 = await s1.post(`/api/me/exam-attempts/${a1.body.id}/submit`).expect(200);
    expect(r1.body).toMatchObject({ scorePercent: 33, passed: false }); // 1 of 3 points < 60%
    // failed with attempts left: no answer key (it would hand the next attempt its answers)
    expect(r1.body.reviewAvailable).toBe(false);
    expect(JSON.stringify(r1.body)).not.toMatch(/isCorrect|explanation/);
    expect(JSON.stringify((await s1.get(`/api/me/exam-attempts/${a1.body.id}`).expect(200)).body)).not.toMatch(/isCorrect|explanation/);
    await put(a1.body.id, []).expect(400);
    const a2 = await s1.post('/api/me/courses/pcb-design-with-kicad/exam/attempts').expect(201);
    await put(a2.body.id, [
      { questionId: big.id, optionId: right(big)[0] },
      { questionId: small.id, optionId: wrong(small)[0] },
    ]).expect(200);
    const r2 = await s1.post(`/api/me/exam-attempts/${a2.body.id}/submit`).expect(200);
    expect(r2.body).toMatchObject({ scorePercent: 66, passed: true, reviewAvailable: true }); // 2 of 3 points ≥ 60%
    expect(r2.body.questions.find((q: { id: string }) => q.id === big.id).explanationFa).toBe('نرم‌افزار متن‌باز طراحی PCB');
    // passed → the key of the earlier attempts opens too
    expect((await s1.get(`/api/me/exam-attempts/${a1.body.id}`).expect(200)).body.reviewAvailable).toBe(true);
    await s1.post('/api/me/courses/pcb-design-with-kicad/exam/attempts').expect(409);
    await app.get(JobsService).drain();
    const c = await s1.get('/api/me/courses/pcb-design-with-kicad').expect(200);
    expect(c.body.enrollment.completedAt).toBeTruthy();
    expect(c.body.certificate).toMatchObject({ scorePercent: 66 });
    expect(c.body.certificate.pdfUrl).toMatch(/\.pdf$/);
    const list = await s1.get('/api/me/courses').expect(200);
    expect(list.body.find((x: { course: { slug: string } }) => x.course.slug === 'pcb-design-with-kicad')).toMatchObject({
      certificate: { code: c.body.certificate.code },
      exam: { passed: true, open: false },
      nextLesson: null,
      progressPercent: 100,
    });
    const v = await http().get(`/api/certificates/${c.body.certificate.code}`).expect(200);
    expect(v.body).toMatchObject({ valid: true, certType: 'completion', recipientNameFa: 'رضا نوری', titleFa: 'طراحی مدار چاپی با KiCad' });
    expect(await smsTo(app, '09180000011')).toContain('تبریک');
  });

  it('time limit: answers saved after the deadline are refused and the attempt is graded', async () => {
    await prisma.membership.create({ data: { userId: BigInt(await meId(s2)), status: 'approved', termsAcceptedAt: new Date() } });
    const en = await s2.post('/api/courses/pcb-design-with-kicad/enroll').send({}).expect(201);
    await payVia(en.body.payUrl);
    const e = await prisma.enrollment.findFirstOrThrow({ where: { userId: BigInt(await meId(s2)) } });
    await prisma.enrollment.update({ where: { id: e.id }, data: { videosCompletedAt: new Date() } });
    const a = await s2.post('/api/me/courses/pcb-design-with-kicad/exam/attempts').expect(201);
    await prisma.examAttempt.update({ where: { id: BigInt(a.body.id) }, data: { deadlineAt: new Date(Date.now() - 60_000) } });
    const r = await s2.put(`/api/me/exam-attempts/${a.body.id}/answers`).send({ answers: [] }).expect(400);
    expect(r.body.code).toBe('time_up');
    expect((await s2.get(`/api/me/exam-attempts/${a.body.id}`)).body).toMatchObject({ scorePercent: 0, passed: false, reviewAvailable: false });
    // with no attempts left the exam is over for them: now the key may be shown
    const exam = await prisma.exam.findFirstOrThrow({ where: { courseId: BigInt(courseId) } });
    await prisma.exam.update({ where: { id: exam.id }, data: { maxAttempts: 1 } });
    try {
      const last = (await s2.get(`/api/me/exam-attempts/${a.body.id}`).expect(200)).body;
      expect(last.reviewAvailable).toBe(true);
      expect(last.questions[0].options.some((o: { isCorrect?: boolean }) => o.isCorrect === true)).toBe(true);
    } finally {
      await prisma.exam.update({ where: { id: exam.id }, data: { maxAttempts: exam.maxAttempts } });
    }
  });

  it('instructor sees students without their contact details; other students cannot', async () => {
    const r = await teacher.get(`/api/admin/courses/${courseId}/students`).expect(200);
    expect(r.body.total).toBe(2);
    expect(r.body.items.find((x: { user: { firstNameFa: string } }) => x.user.firstNameFa === 'رضا')).toMatchObject({ progressPercent: 100, bestScore: 66, passed: true });
    expect(JSON.stringify(r.body)).not.toMatch(/0918000001[12]/);
    expect(JSON.stringify((await admin.get(`/api/admin/courses/${courseId}/students`)).body)).toContain('09180000011');
    await s3.get(`/api/admin/courses/${courseId}/students`).expect(403);
    // the funnel and last activity for the instructor panel
    expect(r.body.funnel).toMatchObject({ enrolled: 2, passed: 1 });
    expect(r.body.funnel.started).toBeGreaterThanOrEqual(1);
    expect(r.body.items.find((x: { user: { firstNameFa: string } }) => x.user.firstNameFa === 'رضا').lastActivityAt).toBeTruthy();
  });

  it('instructor panel: dashboard numbers, question stats, lesson preview without enrolling', async () => {
    const t = await teacher.get('/api/me/teaching').expect(200);
    const c = t.body.courses.find((x: { id: string }) => x.id === courseId);
    expect(c).toMatchObject({ canEdit: true, sharePercent: 40, students: 2, passed: 1, certificates: 1, status: 'published' });
    expect(c.exam.questions).toBeGreaterThan(0);
    expect(t.body.recent.length).toBeGreaterThan(0);
    expect(JSON.stringify(t.body)).not.toMatch(/0918000001[12]/); // names only
    await s1.get('/api/me/teaching').expect(403);

    const ex = await teacher.get(`/api/admin/courses/${courseId}/exam`).expect(200);
    const st = ex.body.examQuestions.map((q: { stats: { answered: number; correct: number } }) => q.stats);
    expect(st.every((x: { answered: number; correct: number }) => x.correct <= x.answered)).toBe(true);
    expect(st.some((x: { answered: number }) => x.answered > 0)).toBe(true);

    // a lesson that isn't a free preview: the instructor may check it, a stranger may not
    const locked = (await prisma.courseLesson.findFirstOrThrow({ where: { id: { in: lessons.map(BigInt) }, isFreePreview: false, videoStatus: 'ready' } })).id;
    await teacher.get(`/api/lessons/${locked}/play`).expect(200);
    await s3.get(`/api/lessons/${locked}/play`).expect(403);
  });

  it('instructor edits their own public profile; photo only from our uploads', async () => {
    expect((await teacher.get('/api/me/speaker').expect(200)).body.fullNameFa).toBe('دکتر مریم کریمی');
    await teacher.put('/api/me/speaker').send({ fullNameFa: 'دکتر مریم کریمی', photoUrl: 'https://evil.example/x.png' }).expect(400);
    await teacher.put('/api/me/speaker').send({ fullNameFa: 'دکتر مریم کریمی', linkedinUrl: 'https://example.com/me' }).expect(400);
    const r = await teacher
      .put('/api/me/speaker')
      .send({ fullNameFa: 'دکتر مریم کریمی', headlineFa: 'دکترای الکترونیک', bioFa: 'طراح بورد', linkedinUrl: 'https://www.linkedin.com/in/maryam' })
      .expect(200);
    expect(r.body).toMatchObject({ headlineFa: 'دکترای الکترونیک', linkedinUrl: 'https://www.linkedin.com/in/maryam' });
    expect((await http().get(`/api/speakers/${speakerId}`).expect(200)).body.headlineFa).toBe('دکترای الکترونیک');
    await s1.put('/api/me/speaker').send({ fullNameFa: 'کسی دیگه' }).expect(403);
  });
});

describe('earnings & payouts', () => {
  it('instructor stores an encrypted IBAN (checksum-validated), sees it masked', async () => {
    await teacher.put('/api/me/payout-info').send({ iban: 'IR000000000000000000000000', holderName: 'مریم کریمی' }).expect(400);
    const r = await teacher.put('/api/me/payout-info').send({ iban: 'IR06 2960 0000 0010 0324 2000 01', holderName: 'مریم کریمی' }).expect(200);
    expect(r.body.iban).toBe('IR** **** **** **** **** 0001');
    const sp = await prisma.speaker.findUniqueOrThrow({ where: { id: BigInt(speakerId) } });
    expect(sp.payoutIbanEncrypted).toMatch(/^v1:/);
    expect(sp.payoutIbanEncrypted).not.toContain('0324');
    await s1.get('/api/me/earnings').expect(403);
    const e = await teacher.get('/api/me/earnings').expect(200);
    expect(e.body.shares).toEqual([{ course: { slug: 'pcb-design-with-kicad', titleFa: 'طراحی مدار چاپی با KiCad', status: expect.any(String) }, sharePercent: 40 }]);
    expect(e.body.recent.length).toBeGreaterThan(0);
  });

  it('earnings become payable after the hold; finance pays out; refund reverses an unpaid share', async () => {
    let mine = await teacher.get('/api/me/earnings').expect(200);
    expect(mine.body.totals.pending.amount).toBe('6400000');
    await finance.post('/api/admin/payouts').send({ speakerId }).expect(400); // nothing available yet
    const first = await prisma.instructorEarning.findFirstOrThrow({ where: { speakerId: BigInt(speakerId) }, orderBy: { id: 'asc' } });
    await prisma.instructorEarning.update({ where: { id: first.id }, data: { availableAt: new Date(Date.now() - 1000) } });
    const bal = await finance.get('/api/admin/instructors/balances').expect(200);
    expect(bal.body[0]).toMatchObject({ available: '3200000', pending: '3200000', iban: 'IR** **** **** **** **** 0001' });
    expect(bal.body[0]).toMatchObject({ fullNameFa: 'دکتر مریم کریمی', courses: 1, lastPaidAt: null, drafts: 0 });
    const full = await finance.get(`/api/admin/instructors/${speakerId}/payout-info`).expect(200);
    expect(full.body.iban).toBe('IR062960000000100324200001');
    const p = await finance.post('/api/admin/payouts').send({ speakerId, note: 'آذر ۱۴۰۵' }).expect(201);
    expect(p.body.amount).toBe('3200000');
    // the panel: drafts by status, the lines of one payout, the draft counted on the balance
    const drafts = (await finance.get('/api/admin/payouts?status=draft').expect(200)).body;
    expect(drafts.items.map((x: { id: string }) => x.id)).toEqual([p.body.id]);
    expect((await finance.get('/api/admin/payouts?status=paid').expect(200)).body.items).toEqual([]);
    const lines = (await finance.get(`/api/admin/earnings?payoutId=${p.body.id}`).expect(200)).body;
    expect(lines.items.map((x: { id: string }) => x.id)).toEqual([first.id.toString()]);
    expect((await finance.get('/api/admin/instructors/balances').expect(200)).body[0].drafts).toBe(1);
    await finance.post(`/api/admin/payouts/${p.body.id}/paid`).send({}).expect(400);
    const paid = await finance.post(`/api/admin/payouts/${p.body.id}/paid`).send({ bankReference: 'PAYA-123456' }).expect(200);
    expect(paid.body.status).toBe('paid');
    // refund the second student's payment: its unpaid share is reversed
    const pay = await prisma.enrollment.findFirstOrThrow({ where: { userId: BigInt(await meId(s2)) } });
    // the payments list says what each payment bought
    const list = (await finance.get(`/api/admin/payments?purpose=course&pageSize=100`).expect(200)).body;
    const row = list.items.find((x: { id: string }) => x.id === pay.paymentId!.toString());
    expect(row.enrollments).toEqual([{ id: pay.id.toString(), status: 'active', course: { id: courseId, titleFa: 'طراحی مدار چاپی با KiCad' } }]);
    expect(row.eventRegistrations).toEqual([]);
    await finance.post(`/api/admin/payments/${pay.paymentId}/refund`).send({ reason: 'انصراف دانشجو' }).expect(201);
    const after = (await finance.get(`/api/admin/payments?status=refunded&pageSize=100`).expect(200)).body;
    expect(after.items.find((x: { id: string }) => x.id === pay.paymentId!.toString()).refundedBy2).toEqual({ firstNameFa: expect.any(String), lastNameFa: expect.any(String) });
    mine = await teacher.get('/api/me/earnings').expect(200);
    expect(mine.body.totals).toMatchObject({ paid: { amount: '3200000' }, reversed: { amount: '3200000' }, pending: { amount: '0' } });
    expect(mine.body.payouts[0]).toMatchObject({ bankReference: 'PAYA-123456' });
    await s2.get(`/api/lessons/${lessons[1]}/play`).expect(403);
    expect(await prisma.auditLog.count({ where: { action: 'payout_info.view' } })).toBe(1);
  });

  it('refunding a completed course revokes its certificate', async () => {
    const e = await prisma.enrollment.findFirstOrThrow({ where: { userId: BigInt(await meId(s1)) } });
    await finance.post(`/api/admin/payments/${e.paymentId}/refund`).send({ reason: 'test' }).expect(201);
    const cert = await prisma.certificate.findFirstOrThrow({ where: { courseId: BigInt(courseId), userId: e.userId } });
    expect(cert.revokedAt).not.toBeNull();
    // the share was already paid out → it stays paid and a negative clawback line is opened
    const earn = await prisma.instructorEarning.findMany({ where: { enrollmentId: e.id }, orderBy: { id: 'asc' } });
    expect(earn.map((x) => [x.kind, x.status, x.amount])).toEqual([
      ['sale', 'paid', 3200000n],
      ['clawback', 'available', -3200000n],
    ]);
    const bal = await finance.get('/api/admin/instructors/balances').expect(200);
    expect(bal.body[0]).toMatchObject({ available: '-3200000' });
    await finance.post('/api/admin/payouts').send({ speakerId }).expect(400); // no sale to pay
    // a later sale of 3.2M only cancels the debt out …
    const other = await prisma.instructorEarning.findFirstOrThrow({ where: { speakerId: BigInt(speakerId), kind: 'sale', status: 'reversed' } });
    await prisma.instructorEarning.update({ where: { id: other.id }, data: { status: 'available' } }); // stand-in for a new sale
    expect((await finance.post('/api/admin/payouts').send({ speakerId }).expect(400)).body.code).toBe('clawback_exceeds');
    // … a bigger one is paid net of it, even when finance lists only the sale
    await prisma.instructorEarning.update({ where: { id: other.id }, data: { amount: 5000000n } });
    const p = await finance
      .post('/api/admin/payouts')
      .send({ speakerId, earningIds: [other.id.toString()] })
      .expect(201);
    expect(p.body.amount).toBe('1800000');
    await finance.post(`/api/admin/payouts/${p.body.id}/paid`).send({ bankReference: 'PAYA-777' }).expect(200);
    expect((await prisma.instructorEarning.findFirstOrThrow({ where: { enrollmentId: e.id, kind: 'clawback' } })).status).toBe('paid');
    // a second refund call can't open a second clawback
    await finance.post(`/api/admin/payments/${e.paymentId}/refund`).send({ reason: 'again' }).expect(400);
  });
});

describe('certificate template', () => {
  it('preview PNG; custom background and colours are used', async () => {
    const r = await admin.get('/api/admin/certificates/preview?kind=completion').expect(200);
    expect(r.headers['content-type']).toBe('image/png');
    const sharp = (await import('sharp')).default;
    const bg = await sharp({ create: { width: 3508, height: 2480, channels: 3, background: '#203040' } })
      .png()
      .toBuffer();
    const up = await admin.post('/api/admin/uploads/image').attach('file', bg, 'bg.png').expect(201);
    await admin
      .put('/api/admin/settings')
      .send({
        items: [
          { key: 'certificate.background_url', valueFa: up.body.url },
          { key: 'certificate.colors', valueEn: '{"ink":"#FFFFFF","brand":"#FFD000","bad":"red"}' },
        ],
      })
      .expect(200);
    const r2 = await admin.get('/api/admin/certificates/preview').expect(200);
    const px = await sharp(r2.body).extract({ left: 20, top: 20, width: 1, height: 1 }).raw().toBuffer();
    [0x20, 0x30, 0x40].forEach((c, i) => expect(Math.abs(px[i] - c)).toBeLessThanOrEqual(4)); // WebP rounding
    expect(typeof (await admin.post('/api/admin/certificates/render-all').expect(200)).body.queued).toBe('number');
    await admin
      .put('/api/admin/settings')
      .send({
        items: [
          { key: 'certificate.background_url', valueFa: null },
          { key: 'certificate.colors', valueEn: null },
        ],
      })
      .expect(200);
  });
});

describe('elections', () => {
  let id: string;
  let nonMember: Agent;
  it('admin creates; rules validated; draft hidden', async () => {
    await admin
      .post('/api/admin/elections')
      .send({ titleFa: 'انتخابات شورای مرکزی دورهٔ پنجم', seats: 2, maxChoices: 3, votingStartsAt: at(1), votingEndsAt: at(2) })
      .expect(400);
    const e = await admin
      .post('/api/admin/elections')
      .send({
        titleFa: 'انتخابات شورای مرکزی دورهٔ پنجم',
        titleEn: 'Council Election 5',
        termNumber: 5,
        seats: 2,
        maxChoices: 2,
        candidacyOpensAt: at(-1),
        candidacyClosesAt: at(1),
        votingStartsAt: at(2),
        votingEndsAt: at(3),
      })
      .expect(201);
    id = e.body.id;
    await http().get('/api/elections/council-election-5').expect(404);
    await admin.post(`/api/admin/elections/${id}/open`).expect(200);
    expect((await http().get('/api/elections/council-election-5')).body.phase).toBe('candidacy');
  });

  it('candidacy: members only, one per person, admin approves', async () => {
    await prisma.membership.create({ data: { userId: BigInt(await meId(s3)), status: 'approved', termsAcceptedAt: new Date() } });
    nonMember = await login(app, '09180000099');
    await nonMember.post('/api/elections/council-election-5/candidacy').send({ statementFa: 'برنامه' }).expect(403);
    const c1 = await s1.post('/api/elections/council-election-5/candidacy').send({ statementFa: 'برنامهٔ من: کارگاه‌های بیشتر' }).expect(201);
    expect(c1.body).toMatchObject({ fullNameFa: 'رضا نوری', status: 'pending' });
    await s1.post('/api/elections/council-election-5/candidacy').send({}).expect(409);
    const c2 = await s3.post('/api/elections/council-election-5/candidacy').send({}).expect(201);
    const c3 = await admin.post(`/api/admin/elections/${id}/candidates`).send({ fullNameFa: 'سارا احمدی' }).expect(201);
    await admin.post(`/api/admin/candidates/${c1.body.id}/review`).send({ status: 'approved' }).expect(200);
    await admin.post(`/api/admin/candidates/${c2.body.id}/review`).send({ status: 'approved' }).expect(200);
    const pub = await http().get('/api/elections/council-election-5').expect(200);
    expect(pub.body.candidates.map((c: { id: string }) => c.id).sort()).toEqual([c1.body.id, c2.body.id, c3.body.id].sort());
  });

  it('voting: window, eligibility, choice limits, one ballot, and votes not linkable to voters', async () => {
    const cands = (await http().get('/api/elections/council-election-5')).body.candidates.map((c: { id: string }) => c.id);
    await s1
      .post('/api/elections/council-election-5/vote')
      .send({ candidateIds: [cands[0]] })
      .expect(400); // not voting yet
    await prisma.election.update({
      where: { id: BigInt(id) },
      data: { candidacyOpensAt: new Date(Date.now() - 3 * H), candidacyClosesAt: new Date(Date.now() - 2 * H), votingStartsAt: new Date(Date.now() - H) },
    });
    const me = await s1.get('/api/elections/council-election-5').expect(200);
    expect(me.body.me).toMatchObject({ eligible: true, canVote: true, hasVoted: false });
    await s1.post('/api/elections/council-election-5/vote').send({ candidateIds: cands }).expect(400); // 3 > maxChoices
    await s1
      .post('/api/elections/council-election-5/vote')
      .send({ candidateIds: [cands[0], cands[0]] })
      .expect(400);
    await nonMember
      .post('/api/elections/council-election-5/vote')
      .send({ candidateIds: [cands[0]] })
      .expect(403);
    await s1
      .post('/api/elections/council-election-5/vote')
      .send({ candidateIds: [cands[0], cands[1]] })
      .expect(200);
    await s1
      .post('/api/elections/council-election-5/vote')
      .send({ candidateIds: [cands[2]] })
      .expect(409);
    await s3
      .post('/api/elections/council-election-5/vote')
      .send({ candidateIds: [cands[0], cands[2]] })
      .expect(200);
    await s2
      .post('/api/elections/council-election-5/vote')
      .send({ candidateIds: [cands[2]] })
      .expect(200);
    const votes = await prisma.electionVote.findMany({ where: { electionId: BigInt(id) } });
    expect(votes.every((v) => /^[0-9a-f-]{36}$/.test(v.id))).toBe(true);
    const voters = await prisma.electionVoter.findMany({ where: { electionId: BigInt(id) } });
    expect(voters.every((v) => v.votedAt.getUTCHours() === 0 && v.votedAt.getUTCMinutes() === 0)).toBe(true);
    expect((await prisma.auditLog.findMany({ where: { entityType: 'election_votes' } })).length).toBe(0);
    await admin.get(`/api/admin/elections/${id}/results`).expect(400); // still open
  });

  it('results: tie at the last seat must be resolved; then published', async () => {
    await prisma.election.update({ where: { id: BigInt(id) }, data: { votingEndsAt: new Date(Date.now() - 1000) } });
    const r = await admin.get(`/api/admin/elections/${id}/results`).expect(200);
    // votes: c0=2, c1=1, c2=2 → two seats, no tie
    expect(r.body.rows.map((x: { votes: number }) => x.votes)).toEqual([2, 2, 1]);
    expect(r.body).toMatchObject({ voters: 3, tieAtLastSeat: false });
    expect(r.body.eligible).toBeGreaterThanOrEqual(3);
    expect((await http().get('/api/elections/council-election-5')).body.results).toBeNull();
    const p = await admin.post(`/api/admin/elections/${id}/publish`).send({}).expect(200);
    expect(p.body.elected).toHaveLength(2);
    const pub = await http().get('/api/elections/council-election-5').expect(200);
    expect(pub.body.phase).toBe('published');
    expect(pub.body.results.rows.filter((x: { isElected: boolean }) => x.isElected)).toHaveLength(2);
    await admin.post(`/api/admin/elections/${id}/publish`).send({}).expect(400);
  });
});
