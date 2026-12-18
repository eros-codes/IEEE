import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { EnrollmentsService } from '../src/courses/enrollments.service';
import { RbacService } from '../src/rbac/rbac.service';
import { smsOutbox } from '../src/notify/sms.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp, smsTo, wait } from './helpers';

/**
 * Logic and concurrency (phase 3 of the review): what happens when things are done in an unusual order or at the
 * same moment. Each case failed on the code before the fix.
 */
let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, manager: Agent;
const http = () => request(app.getHttpServer());
const H = 3_600_000;
const at = (h: number) => new Date(Date.now() + h * H).toISOString();
const meId = async (a: Agent) => (await a.get('/api/auth/me')).body.id as string;
const users: Record<number, Agent> = {};
const phone = (n: number) => `0915100${String(n).padStart(4, '0')}`;
const user = async (n: number) => (users[n] ??= await login(app, phone(n), { email: `lg${n}@test.local`, firstNameFa: 'کاربر', lastNameFa: 'آزمون' }));
const smsCount = (p: string, has: string) => smsOutbox.filter((m) => m.phone === p && m.text.includes(has)).length;

let seq = 0;
/** A published free event; `over` overrides the body. */
async function event(over: Record<string, unknown> = {}) {
  const n = ++seq;
  const ev = await manager
    .post('/api/admin/events')
    .send(body({ titleEn: `Logic Event ${n}`, ...over }))
    .expect(201);
  await manager.post(`/api/admin/events/${ev.body.id}/status`).send({ status: 'published' }).expect(200);
  return { id: ev.body.id as string, slug: ev.body.slug as string };
}
function body(over: Record<string, unknown> = {}) {
  return {
    eventType: 'workshop',
    titleFa: 'رویداد آزمون منطق',
    venueFa: 'سالن ۱',
    sessions: [{ titleFa: 'جلسه', startsAt: at(48), endsAt: at(50) }],
    capacity: null,
    hasWaitlist: false,
    price: '0',
    memberPrice: null,
    ...over,
  };
}

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  manager = await login(app, '09151000999', { email: 'lg-mgr@test.local' });
  await admin
    .post(`/api/admin/users/${await meId(manager)}/roles`)
    .send({ roleKey: 'event_manager' })
    .expect(201);
});
afterAll(() => app.close());

describe('event registration', () => {
  it('the waitlist is served first: raising the capacity promotes it, and a newcomer never jumps it', async () => {
    const e = await event({ capacity: 1, hasWaitlist: true });
    const [a, b, c, d] = [await user(1), await user(2), await user(3), await user(4)];
    expect((await a.post(`/api/events/${e.slug}/register`).send({}).expect(201)).body.registration.status).toBe('confirmed');
    const rb = await b.post(`/api/events/${e.slug}/register`).send({}).expect(201);
    expect(rb.body.registration.status).toBe('waitlisted');

    // the organizers make room (and close the waitlist to newcomers): the person already waiting gets the seat at
    // once, with an SMS
    await manager
      .put(`/api/admin/events/${e.id}`)
      .send(body({ titleEn: 'Logic Event 1', capacity: 2, hasWaitlist: false }))
      .expect(200);
    expect((await b.get(`/api/me/registrations/${rb.body.registration.id}`)).body.status).toBe('confirmed');
    expect(await smsTo(app, phone(2))).toContain('جا باز شد');
    await prisma.event.update({ where: { id: BigInt(e.id) }, data: { hasWaitlist: true } });

    // full again; c waits. A seat that appears without the panel (here: the row changed directly) still goes to c,
    // not to d who registers after
    const rc = await c.post(`/api/events/${e.slug}/register`).send({}).expect(201);
    expect(rc.body.registration.status).toBe('waitlisted');
    await prisma.event.update({ where: { id: BigInt(e.id) }, data: { capacity: 3 } });
    const rd = await d.post(`/api/events/${e.slug}/register`).send({}).expect(201);
    expect((await c.get(`/api/me/registrations/${rc.body.registration.id}`)).body.status).toBe('confirmed');
    expect(rd.body.registration.status).toBe('waitlisted');
  });

  it('a registration waiting on the event lock sees the event as it is then: cancelled means no seat', async () => {
    const e = await event();
    const u = await user(5);
    // someone else holds the event's registration lock (as a cancel in progress would)
    let release!: () => void;
    let locked = false;
    const held = prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(1, ${Number(e.id)}::int)`;
        locked = true;
        await new Promise<void>((r) => (release = r));
      },
      { timeout: 20_000 },
    );
    while (!locked) await wait(10);
    const reg = u
      .post(`/api/events/${e.slug}/register`)
      .send({})
      .then((r) => r);
    await wait(300); // the request has read the (still published) event and is waiting for the lock
    await prisma.event.update({ where: { id: BigInt(e.id) }, data: { status: 'cancelled' } });
    release();
    await held;
    const r = await reg;
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('registration_cancelled');
    expect(await prisma.eventRegistration.count({ where: { eventId: BigInt(e.id) } })).toBe(0);
  });

  it('confirmed by the organizers (paid in person): the online payment left open for it is not taken as well', async () => {
    const e = await event({ price: '2000000' });
    const u = await user(7);
    const r = await u.post(`/api/events/${e.slug}/register`).send({}).expect(201);
    await manager.patch(`/api/admin/registrations/${r.body.registration.id}`).send({ status: 'confirmed', note: 'نقدی' }).expect(200);
    const authority = (r.body.payUrl as string).split('/').pop()!;
    const cb = await http().get(`/api/payments/callback?Authority=${authority}&Status=OK`).expect(302);
    expect(cb.headers.location).toContain('payment=failed');
    const reg = await prisma.eventRegistration.findUniqueOrThrow({ where: { id: BigInt(r.body.registration.id) }, include: { payment: true } });
    expect([reg.status, reg.payment?.status]).toEqual(['confirmed', 'failed']);
  });

  it('cancelling an event gives the unpaid holds their discount use back', async () => {
    const e = await event({ price: '2000000' });
    const code = await admin.post('/api/admin/discounts').send({ code: 'LGHOLD', percentOff: 50, maxUses: 1 }).expect(201);
    const u = await user(6);
    await u.post(`/api/events/${e.slug}/register`).send({ discountCode: 'LGHOLD' }).expect(201);
    expect((await prisma.discountCode.findUniqueOrThrow({ where: { id: BigInt(code.body.id) } })).usedCount).toBe(1);
    await manager.post(`/api/admin/events/${e.id}/status`).send({ status: 'cancelled' }).expect(200);
    expect((await prisma.discountCode.findUniqueOrThrow({ where: { id: BigInt(code.body.id) } })).usedCount).toBe(0);
  });
});

describe('teams', () => {
  let e: { id: string; slug: string };
  beforeAll(async () => {
    e = await event({ eventType: 'competition', isTeamBased: true, minTeamSize: 1, maxTeamSize: 3 });
  });

  it('the leader leaves: the longest-standing member leads (and sees the invite code); the last one out frees the name', async () => {
    const [a, b, c, d] = [await user(11), await user(12), await user(13), await user(14)];
    const ra = await a
      .post(`/api/events/${e.slug}/register`)
      .send({ team: { mode: 'create', name: 'آلفا' } })
      .expect(201);
    const rb = await b
      .post(`/api/events/${e.slug}/register`)
      .send({ team: { mode: 'join', code: ra.body.team.inviteCode } })
      .expect(201);
    await wait(5);
    const rc = await c
      .post(`/api/events/${e.slug}/register`)
      .send({ team: { mode: 'join', code: ra.body.team.inviteCode } })
      .expect(201);

    await a.delete(`/api/me/registrations/${ra.body.registration.id}`).expect(200);
    const tb = await b.get(`/api/me/registrations/${rb.body.registration.id}/team`).expect(200);
    expect(tb.body.inviteCode).toBe(ra.body.team.inviteCode);
    expect(tb.body.members).toHaveLength(2);
    expect(tb.body.members.find((m: { isLeader: boolean }) => m.isLeader).id).toBe(await meId(b));
    expect(await smsTo(app, phone(12))).toContain('سرپرست تیم شدید');
    expect((await c.get(`/api/me/registrations/${rc.body.registration.id}/team`)).body.inviteCode).toBeNull();

    await b.delete(`/api/me/registrations/${rb.body.registration.id}`).expect(200);
    await c.delete(`/api/me/registrations/${rc.body.registration.id}`).expect(200);
    expect(await prisma.eventTeam.count({ where: { eventId: BigInt(e.id) } })).toBe(0);
    // the name is free again, and the leader can come back with it
    await d
      .post(`/api/events/${e.slug}/register`)
      .send({ team: { mode: 'create', name: 'آلفا' } })
      .expect(201);
  });

  it('a team that already has results stays, even when everyone has left', async () => {
    const u = await user(15);
    const r = await u
      .post(`/api/events/${e.slug}/register`)
      .send({ team: { mode: 'create', name: 'بتا' } })
      .expect(201);
    await manager
      .put(`/api/admin/events/${e.id}/scores`)
      .send({ entries: [{ teamId: r.body.team.id, roundNo: 1, score: 12 }] })
      .expect(200);
    await u.delete(`/api/me/registrations/${r.body.registration.id}`).expect(200);
    expect(await prisma.eventTeam.count({ where: { id: BigInt(r.body.team.id) } })).toBe(1);
  });
});

describe('scores', () => {
  let e: { id: string; slug: string };
  let regs: string[];
  beforeAll(async () => {
    e = await event({ eventType: 'competition' });
    regs = [];
    for (const n of [21, 22, 23]) regs.push((await (await user(n)).post(`/api/events/${e.slug}/register`).send({}).expect(201)).body.registration.id);
  });
  const board = async () => (await http().get(`/api/events/${e.slug}/leaderboard`).expect(200)).body;

  it('emptying a score takes the entrant off the round (0 would still rank them)', async () => {
    await manager
      .put(`/api/admin/events/${e.id}/scores`)
      .send({
        entries: [
          { registrationId: regs[0], roundNo: 1, roundLabelFa: 'مقدماتی', score: 30 },
          { registrationId: regs[1], roundNo: 1, roundLabelFa: 'مقدماتی', score: 20 },
        ],
      })
      .expect(200);
    expect((await board()).rows).toHaveLength(2);
    await manager
      .put(`/api/admin/events/${e.id}/scores`)
      .send({ entries: [{ registrationId: regs[1], roundNo: 1, score: null }] })
      .expect(200);
    const b = await board();
    expect(b.rows.map((r: { registrationId: string }) => r.registrationId)).toEqual([regs[0]]);
  });

  it('a round has one name: renaming it in a save renames it for everyone in the round', async () => {
    await manager
      .put(`/api/admin/events/${e.id}/scores`)
      .send({ entries: [{ registrationId: regs[2], roundNo: 1, roundLabelFa: 'نیمه‌نهایی', score: 25 }] })
      .expect(200);
    expect((await board()).rounds).toEqual([{ roundNo: 1, roundLabelFa: 'نیمه‌نهایی' }]);
    expect(new Set((await prisma.competitionScore.findMany({ where: { eventId: BigInt(e.id), roundNo: 1 } })).map((s) => s.roundLabelFa))).toEqual(new Set(['نیمه‌نهایی']));
  });

  it('two judges saving the same entrant at once: both saves succeed, one row', async () => {
    const saves = await Promise.all(
      [1, 2, 3, 4, 5].map((k) => manager.put(`/api/admin/events/${e.id}/scores`).send({ entries: [{ registrationId: regs[0], roundNo: 2, score: k }] })),
    );
    expect(saves.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(await prisma.competitionScore.count({ where: { registrationId: BigInt(regs[0]), roundNo: 2 } })).toBe(1);
  });

  it('a participant whose registration was cancelled drops off the public board', async () => {
    await manager.patch(`/api/admin/registrations/${regs[2]}`).send({ status: 'cancelled' }).expect(200);
    expect((await board()).rows.map((r: { registrationId: string }) => r.registrationId)).not.toContain(regs[2]);
  });
});

describe('at the door and after', () => {
  let e: { id: string; slug: string };
  beforeAll(async () => {
    // happening now
    e = await event({ sessions: [{ titleFa: 'جلسه', startsAt: at(-0.5), endsAt: at(1) }], registrationClosesAt: at(0.5), hasCertificate: true, certificateMinAttendance: 50 });
  });

  it('one ticket read twice at the same moment is one check-in, not an error', async () => {
    const u = await user(31);
    const r = await u.post(`/api/events/${e.slug}/register`).send({}).expect(201);
    const code = r.body.registration.checkinCode as string;
    const both = await Promise.all([manager.post('/api/checkin').send({ code }), manager.post('/api/checkin').send({ code })]);
    expect(both.map((x) => x.status)).toEqual([200, 200]);
    expect(both.map((x) => x.body.alreadyCheckedIn).sort()).toEqual([false, true]);
    expect(await prisma.sessionAttendance.count({ where: { registrationId: BigInt(r.body.registration.id) } })).toBe(1);
  });

  it('"issue certificates" pressed twice at once: everyone gets one, nobody two, no error', async () => {
    for (const n of [32, 33, 34]) {
      const r = await (await user(n)).post(`/api/events/${e.slug}/register`).send({}).expect(201);
      await manager.post('/api/checkin').send({ code: r.body.registration.checkinCode }).expect(200);
    }
    const both = await Promise.all([1, 2].map(() => admin.post(`/api/admin/events/${e.id}/certificates?beforeEnd=true`)));
    expect(both.map((x) => x.status)).toEqual([201, 201]);
    expect(both[0].body.issued + both[1].body.issued).toBe(4);
    expect(await prisma.certificate.count({ where: { eventId: BigInt(e.id) } })).toBe(4);
  });
});

describe('calls for papers', () => {
  let e: { id: string; slug: string };
  beforeAll(async () => {
    e = await event({ submissionsCloseAt: at(24) });
  });
  const paper = { title: 'طراحی فیلتر دیجیتال', abstract: 'چکیده‌ای به طول کافی برای این که از پنجاه نویسه بیشتر شود و پذیرفته شود.' };

  it('a double click sends one submission', async () => {
    const u = await user(41);
    const r = await Promise.all([1, 2, 3].map(() => u.post(`/api/events/${e.slug}/submissions`).send(paper)));
    expect(r.map((x) => x.status).sort()).toEqual([201, 409, 409]);
  });

  it('the author withdrawing while the organizer decides: it stays withdrawn', async () => {
    const u = await user(42);
    for (let i = 0; i < 4; i++) {
      const s = await u.post(`/api/events/${e.slug}/submissions`).send(paper).expect(201);
      await Promise.all([u.post(`/api/me/submissions/${s.body.id}/withdraw`), manager.post(`/api/admin/submissions/${s.body.id}/review`).send({ status: 'accepted' })]);
      expect((await prisma.eventSubmission.findUniqueOrThrow({ where: { id: BigInt(s.body.id) } })).status).toBe('withdrawn');
    }
  });
});

describe('courses', () => {
  let courseId: bigint;
  const slug = 'logic-course';
  beforeAll(async () => {
    const c = await prisma.course.create({ data: { slug, titleFa: 'دورهٔ آزمون منطق', status: 'published', price: 2_000_000n, hasCertificate: true, publishedAt: new Date() } });
    courseId = c.id;
    const s = await prisma.courseSection.create({ data: { courseId, titleFa: 'فصل', sortOrder: 0 } });
    await prisma.courseLesson.create({
      data: { sectionId: s.id, titleFa: 'درس', sortOrder: 0, videoStatus: 'ready', videoAssetId: 'local:videos/logic.mp4', durationSeconds: 60 },
    });
  });

  it('finishing twice at the same moment: one certificate, one SMS', async () => {
    const u = await user(51);
    const e = await prisma.enrollment.create({ data: { courseId, userId: BigInt(await meId(u)), status: 'active', amount: 0n, videosCompletedAt: new Date() } });
    const svc = app.get(EnrollmentsService);
    await Promise.all([svc.complete(e.id, null, null), svc.complete(e.id, null, null), svc.complete(e.id, null, null)]);
    expect(await prisma.certificate.count({ where: { courseId, userId: e.userId } })).toBe(1);
    // with Redis the SMS goes through the queue: wait for it before counting
    await smsTo(app, phone(51));
    expect(smsCount(phone(51), 'تبریک')).toBe(1);
  });

  it('«start the exam» pressed twice: one attempt, both get it', async () => {
    const u = await user(52);
    await prisma.enrollment.create({ data: { courseId, userId: BigInt(await meId(u)), status: 'active', amount: 0n, videosCompletedAt: new Date() } });
    const exam = await prisma.exam.create({ data: { courseId, titleFa: 'آزمون', isActive: true, passingScore: 50, maxAttempts: 3 } });
    const q = await prisma.examQuestion.create({ data: { examId: exam.id, bodyFa: 'یک به علاوهٔ یک؟', sortOrder: 0 } });
    await prisma.examOption.createMany({
      data: [
        { questionId: q.id, bodyFa: '۲', isCorrect: true, sortOrder: 0 },
        { questionId: q.id, bodyFa: '۳', sortOrder: 1 },
      ],
    });
    const r = await Promise.all([1, 2, 3].map(() => u.post(`/api/me/courses/${slug}/exam/attempts`)));
    expect(r.map((x) => x.status)).toEqual([201, 201, 201]);
    expect(new Set(r.map((x) => x.body.id)).size).toBe(1);
    await prisma.exam.update({ where: { id: exam.id }, data: { isActive: false } });
  });

  it("enrolling again after an abandoned payment: the code isn't «already used», and the old payment is dropped", async () => {
    await admin.post('/api/admin/discounts').send({ code: 'LGCOURSE', percentOff: 20, appliesTo: 'courses' }).expect(201);
    const u = await user(53);
    const first = await u.post(`/api/courses/${slug}/enroll`).send({ discountCode: 'LGCOURSE' }).expect(201);
    expect(first.body.enrollment.status).toBe('pending_payment');
    const again = await u.post(`/api/courses/${slug}/enroll`).send({ discountCode: 'LGCOURSE' }).expect(201);
    expect(again.body.enrollment.amount).toBe('1600000');
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: BigInt(first.body.enrollment.payment.id) } })).status).toBe('failed');
  });

  it('a code used once per person: an unpaid enrollment on another course still holds it', async () => {
    await admin.post('/api/admin/discounts').send({ code: 'LGTWICE', percentOff: 20, appliesTo: 'courses' }).expect(201);
    const other = await prisma.course.create({ data: { slug: 'logic-course-2', titleFa: 'دورهٔ دوم آزمون منطق', status: 'published', price: 1_000_000n, publishedAt: new Date() } });
    const u = await user(58);
    await u.post(`/api/courses/${slug}/enroll`).send({ discountCode: 'LGTWICE' }).expect(201);
    // otherwise both could be paid, and the one-per-person code would have been used twice
    const r = await u.post(`/api/courses/${other.slug}/enroll`).send({ discountCode: 'LGTWICE' }).expect(400);
    expect(r.body.code).toBe('discount_invalid');
  });

  it('refunded, then bought again: the second sale gives the instructor a share of its own', async () => {
    const sp = await admin.post('/api/admin/speakers').send({ fullNameFa: 'مدرس آزمون منطق' }).expect(201);
    await admin
      .put(`/api/admin/courses/${courseId}/instructors`)
      .send({ items: [{ speakerId: sp.body.id, revenueSharePercent: 40 }] })
      .expect(200);
    const u = await user(55);
    const buy = async () => {
      const r = await u.post(`/api/courses/${slug}/enroll`).send({}).expect(201);
      const authority = (r.body.payUrl as string).split('/').pop()!;
      await http().get(`/api/payments/callback?Authority=${authority}&Status=OK`).expect(302);
      return BigInt(r.body.enrollment.payment.id);
    };
    const p1 = await buy();
    await admin.post(`/api/admin/payments/${p1}/refund`).send({ reason: 'انصراف دانشجو' }).expect(201);
    const p2 = await buy();
    const lines = await prisma.instructorEarning.findMany({ where: { speakerId: BigInt(sp.body.id) }, orderBy: { id: 'asc' } });
    expect(lines.map((l) => [l.paymentId, l.kind, l.status, l.amount])).toEqual([
      [p1, 'sale', 'reversed', 800_000n],
      [p2, 'sale', 'pending', 800_000n],
    ]);
  });

  it('two reviewers approving at once: one goes through, the «published» SMS goes out once', async () => {
    const c = await prisma.course.create({ data: { slug: 'logic-review', titleFa: 'دورهٔ بررسی هم‌زمان', status: 'in_review', price: 0n, announcedAt: new Date() } });
    const s = await prisma.courseSection.create({ data: { courseId: c.id, titleFa: 'فصل', sortOrder: 0 } });
    await prisma.courseLesson.create({
      data: { sectionId: s.id, titleFa: 'درس', sortOrder: 0, videoStatus: 'ready', videoAssetId: 'local:videos/logic.mp4', durationSeconds: 60 },
    });
    const w = await user(54);
    await w.post('/api/me/courses/logic-review/waitlist').expect(200);
    const r = await Promise.all([1, 2].map(() => admin.post(`/api/admin/courses/${c.id}/review`).send({ decision: 'approve' })));
    // the second sees either the new status (400) or loses the conditional update (409)
    expect(r.filter((x) => x.status === 200)).toHaveLength(1);
    expect(r.filter((x) => x.status !== 200).map((x) => x.body.code)).toEqual(['bad_status']);
    await smsTo(app, phone(54));
    expect(smsCount(phone(54), 'منتشر شد')).toBe(1);
  });
});

describe('elections', () => {
  it('once voting has begun a candidate is fixed (name, account, place) and stays on the ballot; the statement can change', async () => {
    const el = await prisma.election.create({
      data: {
        slug: 'logic-vote',
        titleFa: 'انتخابات آزمون',
        seats: 1,
        maxChoices: 1,
        status: 'voting',
        votingStartsAt: new Date(Date.now() - H),
        votingEndsAt: new Date(Date.now() + H),
      },
    });
    const c = await prisma.electionCandidate.create({ data: { electionId: el.id, fullNameFa: 'نامزد یک', status: 'approved' } });
    await admin.put(`/api/admin/candidates/${c.id}`).send({ fullNameFa: 'کس دیگری' }).expect(400);
    await admin.put(`/api/admin/candidates/${c.id}`).send({ fullNameFa: 'نامزد یک', sortOrder: 5 }).expect(400);
    await admin.put(`/api/admin/candidates/${c.id}`).send({ fullNameFa: 'نامزد یک', statementFa: 'برنامهٔ اصلاح‌شده' }).expect(200);
    await admin.delete(`/api/admin/candidates/${c.id}`).expect(400);
    const row = await prisma.electionCandidate.findUniqueOrThrow({ where: { id: c.id } });
    expect([row.fullNameFa, row.statementFa]).toEqual(['نامزد یک', 'برنامهٔ اصلاح‌شده']);
    expect(await prisma.auditLog.count({ where: { action: 'candidate.update', entityId: c.id } })).toBe(1);
  });
});

describe('follow-ups', () => {
  const lesson = async (sectionId: bigint, durationSeconds: number | null, sortOrder: number) =>
    prisma.courseLesson.create({ data: { sectionId, titleFa: `درس ${sortOrder}`, sortOrder, videoStatus: 'ready', videoAssetId: 'local:videos/logic.mp4', durationSeconds } });

  it("a lesson whose video length is unknown doesn't hold the course up; once someone enters it, it counts", async () => {
    const c = await prisma.course.create({ data: { slug: 'logic-len', titleFa: 'دورهٔ مدت نامعلوم', status: 'published', price: 0n, publishedAt: new Date() } });
    const sec = await prisma.courseSection.create({ data: { courseId: c.id, titleFa: 'فصل', sortOrder: 0 } });
    const known = await lesson(sec.id, 60, 0);
    const unknown = await lesson(sec.id, null, 1);
    const u = await user(61);
    const e = await prisma.enrollment.create({ data: { courseId: c.id, userId: BigInt(await meId(u)), status: 'active', amount: 0n } });
    await u.post(`/api/me/lessons/${unknown.id}/progress`).send({ positionSeconds: 30, watchedDelta: 30 }).expect(200);
    const r = await u.post(`/api/me/lessons/${known.id}/progress`).send({ positionSeconds: 60, watchedDelta: 60 }).expect(200);
    expect(r.body.justCompleted).toBe(true);
    expect((await prisma.enrollment.findUniqueOrThrow({ where: { id: e.id } })).completedAt).not.toBeNull();

    // the editor enters the missing length (10 minutes); a measured length isn't replaced
    const cur = {
      sections: [
        {
          id: sec.id.toString(),
          titleFa: 'فصل',
          lessons: [
            { id: known.id.toString(), titleFa: 'درس ۰', durationSeconds: 999 },
            { id: unknown.id.toString(), titleFa: 'درس ۱', durationSeconds: 600 },
          ],
        },
      ],
    };
    await admin.put(`/api/admin/courses/${c.id}/curriculum`).send(cur).expect(200);
    const lens = await prisma.courseLesson.findMany({ where: { sectionId: sec.id }, orderBy: { sortOrder: 'asc' }, select: { durationSeconds: true } });
    expect(lens.map((l) => l.durationSeconds)).toEqual([60, 600]);
  });

  it('a student stuck before the fix (every lesson with a length watched) completes on the next visit', async () => {
    const c = await prisma.course.create({ data: { slug: 'logic-stuck', titleFa: 'دورهٔ گیرکرده', status: 'published', price: 0n, publishedAt: new Date() } });
    const sec = await prisma.courseSection.create({ data: { courseId: c.id, titleFa: 'فصل', sortOrder: 0 } });
    const l = await lesson(sec.id, 60, 0);
    await lesson(sec.id, null, 1);
    const u = await user(62);
    const e = await prisma.enrollment.create({ data: { courseId: c.id, userId: BigInt(await meId(u)), status: 'active', amount: 0n } });
    await prisma.lessonProgress.create({ data: { enrollmentId: e.id, lessonId: l.id, watchedSeconds: 60, lastPositionSeconds: 60, completedAt: new Date() } });
    await u.post(`/api/me/lessons/${l.id}/progress`).send({ positionSeconds: 10, watchedDelta: 0 }).expect(200);
    expect((await prisma.enrollment.findUniqueOrThrow({ where: { id: e.id } })).completedAt).not.toBeNull();
  });

  it('a student who has seen the answer key gets no new attempt when the limit is raised', async () => {
    const c = await prisma.course.create({ data: { slug: 'logic-key', titleFa: 'دورهٔ آزمون', status: 'published', price: 0n, publishedAt: new Date() } });
    const exam = await prisma.exam.create({ data: { courseId: c.id, titleFa: 'آزمون', isActive: true, passingScore: 100, maxAttempts: 1 } });
    const q = await prisma.examQuestion.create({ data: { examId: exam.id, bodyFa: 'دو به علاوهٔ دو؟', sortOrder: 0 } });
    await prisma.examOption.createMany({
      data: [
        { questionId: q.id, bodyFa: '۴', isCorrect: true, sortOrder: 0 },
        { questionId: q.id, bodyFa: '۵', sortOrder: 1 },
      ],
    });
    const u = await user(63);
    await prisma.enrollment.create({ data: { courseId: c.id, userId: BigInt(await meId(u)), status: 'active', amount: 0n, videosCompletedAt: new Date() } });
    const a = await u.post('/api/me/courses/logic-key/exam/attempts').expect(201);
    const done = await u.post(`/api/me/exam-attempts/${a.body.id}/submit`).expect(200); // nothing picked: fails
    expect([done.body.passed, done.body.reviewAvailable]).toEqual([false, true]);

    await prisma.exam.update({ where: { id: exam.id }, data: { maxAttempts: 3 } });
    expect((await u.post('/api/me/courses/logic-key/exam/attempts').expect(400)).body.code).toBe('answers_seen');
    const learn = await u.get('/api/me/courses/logic-key').expect(200);
    expect([learn.body.exam.attemptsLeft, learn.body.exam.canStart]).toEqual([0, false]);
    expect((await u.get(`/api/me/exam-attempts/${a.body.id}`).expect(200)).body.reviewAvailable).toBe(true);
  });

  it('a team under the minimum size gets no score, sees why, and its leader hears when it drops below', async () => {
    const e = await event({ eventType: 'competition', isTeamBased: true, minTeamSize: 2, maxTeamSize: 3 });
    const [a, b] = [await user(64), await user(65)];
    const ra = await a
      .post(`/api/events/${e.slug}/register`)
      .send({ team: { mode: 'create', name: 'گاما' } })
      .expect(201);
    const team = ra.body.team.id as string;
    const view = await a.get(`/api/me/registrations/${ra.body.registration.id}/team`).expect(200);
    expect([view.body.minSize, view.body.confirmed]).toEqual([2, 1]);
    const save = (x: Record<string, unknown>) => manager.put(`/api/admin/events/${e.id}/scores`).send({ entries: [{ teamId: team, roundNo: 1, ...x }] });
    expect((await save({ score: 10 }).expect(400)).body.code).toBe('team_incomplete');
    await save({ score: 0, isDisqualified: true }).expect(200); // disqualifying it is fine
    await save({ score: null }).expect(200);

    const rb = await b
      .post(`/api/events/${e.slug}/register`)
      .send({ team: { mode: 'join', code: ra.body.team.inviteCode } })
      .expect(201);
    await save({ score: 10 }).expect(200);
    await b.delete(`/api/me/registrations/${rb.body.registration.id}`).expect(200);
    expect(await smsTo(app, phone(64))).toContain('تیم ناقص امتیاز نمی‌گیرد');
  });

  describe('an invite holds only while its inviter could still give the role', () => {
    let inviter: Agent;
    let inviterId: bigint;
    const invite = async (n: number) => {
      const r = await inviter
        .post('/api/admin/invites')
        .send({ phone: phone(n), fullNameFa: 'دعوت‌شده', roleKey: 'event_manager' })
        .expect(201);
      return (r.body.link as string).split('/').pop()!;
    };
    beforeAll(async () => {
      const em = await prisma.role.findUniqueOrThrow({ where: { roleKey: 'event_manager' }, include: { rolePermissions: true } });
      const manage = await prisma.permission.findUniqueOrThrow({ where: { permKey: 'users.manage_roles' } });
      await prisma.role.create({
        data: {
          roleKey: 'logic_inviter',
          nameFa: 'دعوت‌کننده',
          rolePermissions: { create: [...em.rolePermissions.map((p) => ({ permissionId: p.permissionId })), { permissionId: manage.id }] },
        },
      });
      inviter = await user(70);
      inviterId = BigInt(await meId(inviter));
      await admin.post(`/api/admin/users/${inviterId}/roles`).send({ roleKey: 'logic_inviter' }).expect(201);
    });

    it('still valid: accepted', async () => {
      const t = await invite(71);
      expect((await http().get(`/api/invites/${t}`).expect(200)).body.revoked).toBe(false);
      await (await user(71)).post(`/api/invites/${t}/accept`).expect(201);
    });

    it('the inviter lost the role: the invite is void', async () => {
      const t = await invite(72);
      await prisma.userRole.deleteMany({ where: { userId: inviterId } });
      app.get(RbacService).invalidate(inviterId);
      expect((await http().get(`/api/invites/${t}`).expect(200)).body.revoked).toBe(true);
      expect((await (await user(72)).post(`/api/invites/${t}/accept`).expect(403)).body.code).toBe('invite_revoked');
      expect(await prisma.userRole.count({ where: { user: { phone: phone(72) } } })).toBe(0);
      await admin.post(`/api/admin/users/${inviterId}/roles`).send({ roleKey: 'logic_inviter' }).expect(201);
    });

    it("the inviter's account was disabled: the invite is void", async () => {
      const t = await invite(73);
      await prisma.user.update({ where: { id: inviterId }, data: { isActive: false } });
      expect((await (await user(73)).post(`/api/invites/${t}/accept`).expect(403)).body.code).toBe('invite_revoked');
    });
  });
});
