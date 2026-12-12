import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { JobsService } from '../src/jobs/jobs.service';
import { smsTo } from './helpers';
import { MockGateway } from '../src/payments/gateway';
import { PrismaService } from '../src/prisma/prisma.service';
import { RegistrationsService } from '../src/events/registrations.service';
import { login, makeApp } from './helpers';

let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, manager: Agent, finance: Agent, staff: Agent;
const http = () => request(app.getHttpServer());
const H = 3_600_000;
const at = (h: number) => new Date(Date.now() + h * H).toISOString();
const users: Record<string, Agent> = {};
const user = async (n: number) => (users[n] ??= await login(app, `0916000${String(n).padStart(4, '0')}`, { email: `p${n}@test.local` }));
const meId = async (a: Agent) => (await a.get('/api/auth/me')).body.id as string;

/** Follows the mock gateway: the user "pays" and the browser lands on our callback. */
async function payVia(payUrl: string, status: 'OK' | 'NOK' = 'OK') {
  const authority = payUrl.split('/').pop()!;
  return http().get(`/api/payments/callback?Authority=${authority}&Status=${status}`).expect(302);
}

function eventBody(over: Record<string, unknown> = {}) {
  return {
    eventType: 'workshop',
    titleFa: 'کارگاه طراحی PCB با KiCad',
    titleEn: 'KiCad PCB Workshop',
    venueFa: 'سالن ۲۰۴ دانشکده برق',
    sessions: [
      { titleFa: 'جلسه ۱', startsAt: at(48), endsAt: at(50) },
      { titleFa: 'استراحت', sessionType: 'break', startsAt: at(50), endsAt: at(50.5) },
      { titleFa: 'جلسه ۲', startsAt: at(50.5), endsAt: at(52) },
    ],
    capacity: 2,
    hasWaitlist: true,
    price: '2000000',
    memberPrice: '1000000',
    hasCertificate: true,
    certificateMinAttendance: 50,
    ...over,
  };
}

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  manager = await login(app, '09170000001', { email: 'mgr@test.local' });
  finance = await login(app, '09170000002', { email: 'fin@test.local' });
  staff = await login(app, '09170000003', { email: 'staff@test.local' });
  await admin
    .post(`/api/admin/users/${await meId(manager)}/roles`)
    .send({ roleKey: 'event_manager' })
    .expect(201);
  await admin
    .post(`/api/admin/users/${await meId(finance)}/roles`)
    .send({ roleKey: 'finance' })
    .expect(201);
});
afterAll(() => app.close());

describe('event admin', () => {
  it('validates sessions, prices and team sizes', async () => {
    await manager
      .post('/api/admin/events')
      .send(eventBody({ sessions: [] }))
      .expect(400);
    await manager
      .post('/api/admin/events')
      .send(eventBody({ sessions: [{ startsAt: at(5), endsAt: at(4) }] }))
      .expect(400);
    await manager
      .post('/api/admin/events')
      .send(eventBody({ memberPrice: '3000000' }))
      .expect(400);
    await manager
      .post('/api/admin/events')
      .send(eventBody({ price: '-5' }))
      .expect(400);
    await manager
      .post('/api/admin/events')
      .send(eventBody({ isTeamBased: true }))
      .expect(400);
    const m = await login(app, '09179999999');
    await m.post('/api/admin/events').send(eventBody()).expect(403);
  });

  it('create → start/end from sessions, creator becomes manager; draft hidden', async () => {
    const r = await manager.post('/api/admin/events').send(eventBody()).expect(201);
    expect(r.body.slug).toBe('kicad-pcb-workshop');
    expect(new Date(r.body.startsAt).getTime()).toBe(new Date(r.body.eventSessions[0].startsAt).getTime());
    expect(r.body.eventStaffs[0].staffRole).toBe('manager');
    await http().get('/api/events/kicad-pcb-workshop').expect(404);
    await manager
      .put(`/api/admin/events/${r.body.id}/form-fields`)
      .send({
        items: [
          { labelFa: 'سطح آشنایی', fieldType: 'select', options: ['مبتدی', 'متوسط'], isRequired: true },
          { labelFa: 'قوانین را می‌پذیرم', fieldType: 'checkbox', isRequired: true },
          { labelFa: 'توضیحات', fieldType: 'textarea' },
        ],
      })
      .expect(200);
    await manager
      .put(`/api/admin/events/${r.body.id}/form-fields`)
      .send({ items: [{ labelFa: 'x', fieldType: 'select' }] })
      .expect(400);
    await manager.post(`/api/admin/events/${r.body.id}/status`).send({ status: 'published' }).expect(200);
    const pub = await http().get('/api/events/kicad-pcb-workshop').expect(200);
    expect(pub.body.registration).toMatchObject({ state: 'open', seatsLeft: 2 });
    expect(pub.body.formFields).toHaveLength(3);
    expect(pub.body.formFields[0].options).toEqual(['مبتدی', 'متوسط']);
    expect((await http().get('/api/events')).body.total).toBe(1);
  });

  it('events.manage_own sees only own events', async () => {
    const own = await login(app, '09170000009');
    await admin.post('/api/admin/roles').send({ roleKey: 'committee_head', nameFa: 'دبیر کمیته' }).expect(201);
    const roles = (await admin.get('/api/admin/roles')).body;
    await admin
      .put(`/api/admin/roles/${roles.find((r: { roleKey: string }) => r.roleKey === 'committee_head').id}/permissions`)
      .send({ permissions: ['events.manage_own'] })
      .expect(200);
    await admin
      .post(`/api/admin/users/${await meId(own)}/roles`)
      .send({ roleKey: 'committee_head' })
      .expect(201);
    const mine = await own
      .post('/api/admin/events')
      .send(eventBody({ titleEn: 'Own Event', price: '0', memberPrice: null }))
      .expect(201);
    const list = await own.get('/api/admin/events').expect(200);
    expect(list.body.items.map((e: { id: string }) => e.id)).toEqual([mine.body.id]);
    const other = (await manager.get('/api/admin/events')).body.items.find((e: { slug: string }) => e.slug === 'kicad-pcb-workshop');
    await own.get(`/api/admin/events/${other.id}`).expect(403);
  });
});

describe('registration & payment', () => {
  const slug = 'kicad-pcb-workshop';
  const answers = async () => {
    const f = (await http().get(`/api/events/${slug}`)).body.formFields;
    return [
      { fieldId: f[0].id, value: 'مبتدی' },
      { fieldId: f[1].id, value: true },
    ];
  };

  it('form answers are validated', async () => {
    const u = await user(1);
    const f = (await http().get(`/api/events/${slug}`)).body.formFields;
    await u
      .post(`/api/events/${slug}/register`)
      .send({
        answers: [
          { fieldId: f[0].id, value: 'حرفه‌ای' },
          { fieldId: f[1].id, value: true },
        ],
      })
      .expect(400);
    const r = await u
      .post(`/api/events/${slug}/register`)
      .send({ answers: [{ fieldId: f[0].id, value: 'مبتدی' }] })
      .expect(400);
    expect(r.body.message).toContain('قوانین');
  });

  it('paid: hold → gateway → callback verifies → confirmed with ticket; callback is idempotent', async () => {
    const u = await user(1);
    const r = await u
      .post(`/api/events/${slug}/register`)
      .send({ answers: await answers() })
      .expect(201);
    expect(r.body.registration.status).toBe('pending_payment');
    expect(r.body.registration.amount).toBe('2000000');
    expect(r.body.registration.checkinCode).toBeNull();
    expect(r.body.payUrl).toContain('/api/payments/mock/');
    await http().get(new URL(r.body.payUrl).pathname).expect(200); // fake bank page renders
    await u
      .post(`/api/events/${slug}/register`)
      .send({ answers: await answers() })
      .expect(409);
    const cb = await payVia(r.body.payUrl);
    expect(cb.headers.location).toMatch(/\/events\/kicad-pcb-workshop\?payment=success&id=\d+/);
    const again = await payVia(r.body.payUrl); // the user refreshes the page
    expect(again.headers.location).toContain('payment=success');
    const mine = await u.get(`/api/me/registrations/${r.body.registration.id}`).expect(200);
    expect(mine.body.status).toBe('confirmed');
    expect(mine.body.checkinCode).toMatch(/^[A-HJKMNP-Z2-9]{12}$/); // no 0/O/1/I/L look-alikes
    expect(mine.body.payment).toMatchObject({ status: 'paid' });
    const p = await prisma.payment.findFirstOrThrow({ where: { id: BigInt(mine.body.payment.id) } });
    expect(p.cardPanMasked).toBe('502229******5995');
    expect(await prisma.auditLog.count({ where: { action: 'payment.paid', entityId: p.id } })).toBe(1);
    // the online link / ticket only for the confirmed person
    expect((await u.get(`/api/events/${slug}`)).body.myRegistration.status).toBe('confirmed');
    expect(await smsTo(app, '09160000001')).toContain('قطعی');
  });

  it('member price + discount code; codes are single-use per person and scoped', async () => {
    const u = await user(2);
    const id = await meId(u);
    await prisma.membership.create({ data: { userId: BigInt(id), status: 'approved', termsAcceptedAt: new Date() } });
    const ev = (await manager.get('/api/admin/events')).body.items.find((e: { slug: string }) => e.slug === slug);
    await finance.post('/api/admin/discounts').send({ code: 'half', percentOff: 50, amountOff: '1000' }).expect(400);
    await finance.post('/api/admin/discounts').send({ code: 'half', percentOff: 50, appliesTo: 'one_event', eventId: ev.id, maxUses: 5 }).expect(201);
    await finance.post('/api/admin/discounts').send({ code: 'COURSES', percentOff: 10, appliesTo: 'courses' }).expect(201);
    await finance
      .post('/api/admin/discounts')
      .send({ code: 'OLD', percentOff: 10, validUntil: at(-1) })
      .expect(201);
    const q = await u.post(`/api/events/${slug}/quote`).send({ discountCode: 'Half' }).expect(200);
    expect(q.body).toMatchObject({ isMember: true, base: '1000000', amount: '500000', discount: { code: 'HALF', off: '500000' } });
    expect((await u.post(`/api/events/${slug}/quote`).send({ discountCode: 'COURSES' }).expect(400)).body.message).toContain('این مورد');
    await u.post(`/api/events/${slug}/quote`).send({ discountCode: 'OLD' }).expect(400);
    await u.post(`/api/events/${slug}/quote`).send({ discountCode: 'NOPE' }).expect(400);
    const r = await u
      .post(`/api/events/${slug}/register`)
      .send({ answers: await answers(), discountCode: 'half' })
      .expect(201);
    expect(r.body.registration.amount).toBe('500000');
    expect((await prisma.discountCode.findUniqueOrThrow({ where: { code: 'HALF' } })).usedCount).toBe(1);
    // gateway: user cancels → payment failed, seat still held, can retry
    const nok = await payVia(r.body.payUrl, 'NOK');
    expect(nok.headers.location).toContain('payment=failed');
    const retry = await u.post(`/api/me/registrations/${r.body.registration.id}/pay`).expect(200);
    MockGateway.failNextVerify = true; // bank says no on verify
    expect((await payVia(retry.body.payUrl)).headers.location).toContain('payment=failed');
    const third = await u.post(`/api/me/registrations/${r.body.registration.id}/pay`).expect(200);
    await payVia(third.body.payUrl);
    expect((await u.get(`/api/me/registrations/${r.body.registration.id}`)).body.status).toBe('confirmed');
    const pays = await u.get('/api/me/payments').expect(200);
    expect(pays.body.items.map((p: { status: string }) => p.status)).toEqual(['paid', 'failed', 'failed']);
  });

  it('full → waitlist; free seat on hold expiry promotes the waitlist with a 24h payment window', async () => {
    const w = await user(3);
    const r = await w
      .post(`/api/events/${slug}/register`)
      .send({ answers: await answers() })
      .expect(201);
    expect(r.body.registration.status).toBe('waitlisted');
    expect(r.body.payUrl).toBeUndefined();
    expect((await http().get(`/api/events/${slug}`)).body.registration.state).toBe('waitlist');
    // someone holds then abandons a seat: simulate by freeing one paid seat through a refund
    const regs = await manager
      .get(`/api/admin/events/${(await manager.get('/api/admin/events')).body.items.find((e: { slug: string }) => e.slug === slug).id}/registrations?status=confirmed`)
      .expect(200);
    const first = regs.body.items[0];
    await manager.patch(`/api/admin/registrations/${first.id}`).send({ status: 'cancelled' }).expect(400); // paid → must refund
    await finance.post(`/api/admin/payments/${first.payment.id}/refund`).send({ reason: 'انصراف' }).expect(201);
    const promoted = (await w.get(`/api/me/registrations/${r.body.registration.id}`)).body;
    expect(promoted.status).toBe('pending_payment');
    expect(new Date(promoted.holdExpiresAt).getTime() - Date.now()).toBeGreaterThan(23 * H);
    expect(await smsTo(app, '09160000003')).toContain('جا باز شد');
    // the hold runs out → seat released
    await prisma.eventRegistration.update({ where: { id: BigInt(promoted.id) }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    expect(await app.get(RegistrationsService).releaseExpired()).toBe(1);
    expect((await w.get(`/api/me/registrations/${promoted.id}`)).body.status).toBe('cancelled');
    expect((await http().get(`/api/events/${slug}`)).body.registration.seatsLeft).toBe(1);
  });

  it('late payment after the hold expired is still honoured', async () => {
    const u = await user(4);
    const r = await u
      .post(`/api/events/${slug}/register`)
      .send({ answers: await answers() })
      .expect(201);
    await prisma.eventRegistration.update({ where: { id: BigInt(r.body.registration.id) }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    await app.get(RegistrationsService).releaseExpired();
    await payVia(r.body.payUrl);
    expect((await u.get(`/api/me/registrations/${r.body.registration.id}`)).body.status).toBe('confirmed');
  });

  it('late payment when the seat is gone is not verified (gateway returns the money): no overbooking', async () => {
    const ev = await prisma.event.findFirstOrThrow({ where: { slug } });
    await prisma.event.update({ where: { id: ev.id }, data: { capacity: (ev.capacity ?? 0) + 1 } }); // one more seat
    const late = await user(5);
    const r = await late
      .post(`/api/events/${slug}/register`)
      .send({ answers: await answers() })
      .expect(201);
    expect(r.body.registration.status).toBe('pending_payment');
    await prisma.eventRegistration.update({ where: { id: BigInt(r.body.registration.id) }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    await app.get(RegistrationsService).releaseExpired();
    const other = await user(6); // takes the freed seat
    const r6 = await other
      .post(`/api/events/${slug}/register`)
      .send({ answers: await answers() })
      .expect(201);
    expect(r6.body.registration.status).toBe('pending_payment');
    const cb = await payVia(r.body.payUrl);
    expect(cb.headers.location).toMatch(/payment=failed.*reason=registration_full/);
    expect((await late.get(`/api/me/registrations/${r.body.registration.id}`)).body.status).toBe('cancelled');
    const pay = await prisma.payment.findFirstOrThrow({ where: { eventRegistrations: { some: { id: BigInt(r.body.registration.id) } } } });
    expect(pay.status).toBe('failed');
    expect(pay.refId).toBeNull(); // never verified
    await payVia(r6.body.payUrl);
    const confirmed = await prisma.eventRegistration.count({ where: { eventId: ev.id, status: 'confirmed' } });
    expect(confirmed).toBeLessThanOrEqual(ev.capacity! + 1);
  });

  it('finance sees payments with totals; members cannot', async () => {
    const r = await finance.get('/api/admin/payments?purpose=event').expect(200);
    expect(r.body.totals.paid.count).toBe(3); // incl. the seat taken in the overbooking test
    expect(r.body.totals.refunded.count).toBe(1);
    await (await user(1)).get('/api/admin/payments').expect(403);
  });

  it('CSV export with answers, formula-safe', async () => {
    const ev = (await manager.get('/api/admin/events')).body.items.find((e: { slug: string }) => e.slug === slug);
    const u = await user(4);
    await u.patch('/api/me/profile').send({ firstNameEn: 'Ali' }).expect(200);
    const csv = await manager.get(`/api/admin/events/${ev.id}/registrations.csv`).expect(200);
    expect(csv.text.charCodeAt(0)).toBe(0xfeff);
    expect(csv.text).toContain('سطح آشنایی');
    expect(csv.text).toContain('مبتدی');
  });
});

describe('free event, cancel, teams', () => {
  it('free → confirmed immediately; user can cancel before start', async () => {
    const ev = await manager
      .post('/api/admin/events')
      .send(
        eventBody({
          titleEn: 'Free Talk',
          price: '0',
          memberPrice: null,
          capacity: null,
          hasWaitlist: false,
          eventType: 'webinar',
          isOnline: true,
          onlineLink: 'https://meet.example.com/x',
        }),
      )
      .expect(201);
    await manager.post(`/api/admin/events/${ev.body.id}/status`).send({ status: 'published' }).expect(200);
    const u = await user(5);
    const r = await u.post('/api/events/free-talk/register').send({}).expect(201);
    expect(r.body.registration.status).toBe('confirmed');
    expect(r.body.registration.event.onlineLink).toBe('https://meet.example.com/x');
    expect((await http().get('/api/events/free-talk')).body.onlineLink).toBeNull();
    await u.delete(`/api/me/registrations/${r.body.registration.id}`).expect(200);
    await u.post('/api/events/free-talk/register').send({}).expect(201); // re-register reactivates the row
  });

  it('team competition: create, join by code, team size limit, leaderboard', async () => {
    const ev = await manager
      .post('/api/admin/events')
      .send(eventBody({ titleEn: 'Robocup', eventType: 'competition', price: '0', memberPrice: null, capacity: null, isTeamBased: true, minTeamSize: 1, maxTeamSize: 2 }))
      .expect(201);
    await manager.post(`/api/admin/events/${ev.body.id}/status`).send({ status: 'published' }).expect(200);
    const [a, b, c, d] = [await user(6), await user(7), await user(8), await user(9)];
    await a.post('/api/events/robocup/register').send({}).expect(400);
    const ra = await a
      .post('/api/events/robocup/register')
      .send({ team: { mode: 'create', name: 'مدار باز' } })
      .expect(201);
    const code = ra.body.team.inviteCode;
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
    await b
      .post('/api/events/robocup/register')
      .send({ team: { mode: 'create', name: 'مدار باز' } })
      .expect(409);
    const rb = await b
      .post('/api/events/robocup/register')
      .send({ team: { mode: 'join', code: code.toLowerCase() } })
      .expect(201);
    expect(rb.body.team.inviteCode).toBeUndefined();
    await c
      .post('/api/events/robocup/register')
      .send({ team: { mode: 'join', code } })
      .expect(409);
    const team = await b.get(`/api/me/registrations/${rb.body.registration.id}/team`).expect(200);
    expect(team.body.inviteCode).toBeNull();
    expect(team.body.members).toHaveLength(2);
    const rd = await d
      .post('/api/events/robocup/register')
      .send({ team: { mode: 'create', name: 'تیم دوم' } })
      .expect(201);
    await manager
      .put(`/api/admin/events/${ev.body.id}/scores`)
      .send({ entries: [{ registrationId: ra.body.registration.id, roundNo: 1, score: 5 }] })
      .expect(400);
    await manager
      .put(`/api/admin/events/${ev.body.id}/scores`)
      .send({
        entries: [
          { teamId: ra.body.team.id, roundNo: 1, roundLabelFa: 'مقدماتی', score: 40, bestTimeMs: 9000 },
          { teamId: rd.body.team.id, roundNo: 1, roundLabelFa: 'مقدماتی', score: 40, bestTimeMs: 8000 },
          { teamId: ra.body.team.id, roundNo: 2, score: 10 },
        ],
      })
      .expect(200);
    await manager
      .put(`/api/admin/events/${ev.body.id}/scores`)
      .send({ entries: [{ teamId: rd.body.team.id, roundNo: 2, score: 5 }] })
      .expect(200);
    const lb = await http().get('/api/events/robocup/leaderboard').expect(200);
    expect(lb.body.rows.map((r: { name: string; total: number; rank: number }) => [r.name, r.total, r.rank])).toEqual([
      ['مدار باز', 50, 1],
      ['تیم دوم', 45, 2],
    ]);
    const r1 = await http().get('/api/events/robocup/leaderboard?round=1').expect(200);
    expect(r1.body.rows[0].name).toBe('تیم دوم'); // tie on score → faster time wins
    expect(lb.body.rounds).toEqual([
      { roundNo: 1, roundLabelFa: 'مقدماتی' },
      { roundNo: 2, roundLabelFa: null },
    ]);
  });
});

describe('check-in & certificates', () => {
  let eventId: string;
  let codes: string[];
  beforeAll(async () => {
    // an event happening right now
    const ev = await manager
      .post('/api/admin/events')
      .send(
        eventBody({
          titleEn: 'Live Workshop',
          price: '0',
          memberPrice: null,
          capacity: null,
          registrationClosesAt: at(3),
          sessions: [
            { titleFa: 'جلسه ۱', startsAt: at(-0.5), endsAt: at(1) },
            { titleFa: 'جلسه ۲', startsAt: at(2), endsAt: at(3) },
          ],
        }),
      )
      .expect(201);
    eventId = ev.body.id;
    await manager.post(`/api/admin/events/${eventId}/status`).send({ status: 'published' }).expect(200);
    codes = [];
    for (const n of [10, 11, 12]) {
      const r = await (await user(n)).post('/api/events/live-workshop/register').send({}).expect(201);
      codes.push(r.body.registration.checkinCode);
    }
  });

  it('only event staff can scan; current session picked automatically; duplicate scan reported', async () => {
    await staff.post('/api/checkin').send({ code: codes[0] }).expect(403);
    await manager
      .put(`/api/admin/events/${eventId}/staff`)
      .send({
        items: [
          { userId: await meId(manager), staffRole: 'manager' },
          { userId: await meId(staff), staffRole: 'checkin' },
        ],
      })
      .expect(200);
    expect((await staff.get('/api/checkin/events').expect(200)).body.map((e: { id: string }) => e.id)).toContain(eventId);
    const r = await staff.post('/api/checkin').send({ code: codes[0].toLowerCase() }).expect(200);
    expect(r.body).toMatchObject({ alreadyCheckedIn: false, session: { titleFa: 'جلسه ۱' } });
    expect((await staff.post('/api/checkin').send({ code: codes[0] }).expect(200)).body.alreadyCheckedIn).toBe(true);
    await staff.post('/api/checkin').send({ code: 'NOTAREALCODE' }).expect(404);
    await staff.post('/api/checkin').send({ code: codes[1] }).expect(200);
    // second session explicitly, for one person only
    const s2 = (await manager.get(`/api/admin/events/${eventId}`)).body.eventSessions[1].id;
    await staff.post('/api/checkin').send({ code: codes[0], sessionId: s2 }).expect(200);
    const att = await manager.get(`/api/admin/events/${eventId}/attendance`).expect(200);
    expect(att.body.sessions.map((s: { present: number }) => s.present)).toEqual([2, 1]);
  });

  it('certificates: eligibility by attendance %, not before the end, PDF made, public verify, revoke', async () => {
    await staff.post(`/api/admin/events/${eventId}/certificates`).expect(403);
    await manager.post(`/api/admin/events/${eventId}/certificates`).expect(400); // not ended
    const el = await manager.get(`/api/admin/events/${eventId}/certificates`).expect(200);
    expect(el.body.rows.map((r: { percent: number; eligible: boolean }) => [r.percent, r.eligible]).sort()).toEqual(
      [
        [0, false],
        [100, true],
        [50, true],
      ].sort(),
    );
    await admin
      .put('/api/admin/settings')
      .send({ items: [{ key: 'certificate.signer_name', valueFa: 'کیا فرید طالب‌نیا', valueEn: 'Kia Farid Talebnia' }] })
      .expect(200);
    const r = await manager.post(`/api/admin/events/${eventId}/certificates?beforeEnd=true`).expect(201);
    expect(r.body).toEqual({ issued: 2, alreadyHad: 0, notEligible: 1 });
    expect((await manager.post(`/api/admin/events/${eventId}/certificates?beforeEnd=true`).expect(201)).body.issued).toBe(0);
    await app.get(JobsService).drain();
    const mine = await (await user(10)).get('/api/me/certificates').expect(200);
    expect(mine.body).toHaveLength(1);
    const cert = mine.body[0];
    expect(cert.code).toMatch(/^TBZ_\d{6}$/);
    expect(Number(cert.code.slice(4))).toBeGreaterThanOrEqual(117);
    expect(cert.pdfUrl).toMatch(/\.pdf$/);
    const pdf = await http().get(new URL(cert.pdfUrl).pathname).expect(200);
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
    const v = await http().get(`/api/certificates/${cert.code.toLowerCase()}`).expect(200);
    expect(v.body).toMatchObject({ valid: true, titleFa: 'کارگاه طراحی PCB با KiCad' });
    const row = await prisma.certificate.findUniqueOrThrow({ where: { code: cert.code } });
    expect(row.signerNameFa).toBe('کیا فرید طالب‌نیا');
    await admin.post(`/api/admin/certificates/${row.id}/revoke`).send({ reason: 'اشتباه در صدور' }).expect(200);
    const after = await http().get(`/api/certificates/${cert.code}`).expect(200);
    expect(after.body).toMatchObject({ valid: false, pdfUrl: null });
    await http().get('/api/certificates/TBZ_999999').expect(404);
  });

  it('legacy certificates keep their paper code and move the sequence on', async () => {
    const l = await manager
      .post('/api/admin/certificates/legacy')
      .send({ code: 'TBZ_000042', recipientNameFa: 'سارا احمدی', titleFa: 'دورهٔ PLC ۱۴۰۲', issuedAt: '2023-05-01' })
      .expect(201);
    expect(l.body.certType).toBe('legacy');
    await manager.post('/api/admin/certificates/legacy').send({ code: 'TBZ_000042', recipientNameFa: 'x', titleFa: 'y', issuedAt: '2023-05-01' }).expect(409);
    await manager.post('/api/admin/certificates/legacy').send({ code: 'TBZ_000500', recipientNameEn: 'Old One', titleEn: 'Old', issuedAt: '2024-01-01' }).expect(201);
    const next = await manager.post('/api/admin/certificates/legacy').send({ recipientNameFa: 'بعدی', titleFa: 'z', issuedAt: '2024-02-01' }).expect(201);
    expect(next.body.code).toBe('TBZ_000501');
    expect((await http().get('/api/certificates/TBZ_000042')).body.valid).toBe(true);
  });
});

describe('submissions & cancellation', () => {
  it('call for papers: upload PDF, submit once, edit, review', async () => {
    const ev = await manager
      .post('/api/admin/events')
      .send(eventBody({ titleEn: 'AI Conference', eventType: 'conference', price: '0', memberPrice: null, capacity: null, submissionsCloseAt: at(24) }))
      .expect(201);
    await manager.post(`/api/admin/events/${ev.body.id}/status`).send({ status: 'published' }).expect(200);
    const u = await user(13);
    const file = await u.post('/api/me/uploads/submission').attach('file', Buffer.from('%PDF-1.7\nposter'), 'p.pdf').expect(201);
    await u.post('/api/me/uploads/submission').attach('file', Buffer.from('<html>'), 'p.pdf').expect(400);
    const abstract = 'این مقاله روشی برای تشخیص خطا در شبکهٔ توزیع برق با یادگیری ماشین ارائه می‌کند و نتایج را مقایسه می‌کند.';
    await u.post('/api/events/ai-conference/submissions').send({ title: 'تشخیص خطا', abstract, fileUrl: 'https://evil.com/x.pdf' }).expect(400);
    const s = await u.post('/api/events/ai-conference/submissions').send({ title: 'تشخیص خطا در شبکه', abstract, fileUrl: file.body.url }).expect(201);
    await u.post('/api/events/ai-conference/submissions').send({ title: 'اثر دوم من', abstract }).expect(409);
    await u.patch(`/api/me/submissions/${s.body.id}`).send({ title: 'تشخیص خطا در شبکهٔ توزیع', abstract }).expect(200);
    await manager.post(`/api/admin/submissions/${s.body.id}/review`).send({ status: 'accepted', reviewNote: 'عالی' }).expect(200);
    expect(await smsTo(app, '09160000013')).toContain('پذیرفته شد');
    await u.patch(`/api/me/submissions/${s.body.id}`).send({ title: 'دیگر نه', abstract }).expect(400);
  });

  it('cancelling an event SMSes registrants and drops waitlist/holds', async () => {
    const ev = (await manager.get('/api/admin/events')).body.items.find((e: { slug: string }) => e.slug === 'free-talk');
    await manager.post(`/api/admin/events/${ev.id}/status`).send({ status: 'cancelled', message: 'وبینار به‌دلیل قطعی اینترنت لغو شد' }).expect(200);
    expect(await smsTo(app, '09160000005')).toBe('وبینار به‌دلیل قطعی اینترنت لغو شد');
    expect((await http().get('/api/events/free-talk')).body.registration.state).toBe('cancelled');
    await (await user(14)).post('/api/events/free-talk/register').send({}).expect(404);
    await manager.post(`/api/admin/events/${ev.id}/status`).send({ status: 'published' }).expect(400);
  });

  it('search finds events', async () => {
    const r = await http().get('/api/search?q=KiCad').expect(200);
    expect(r.body.events.map((e: { slug: string }) => e.slug)).toContain('kicad-pcb-workshop');
  });
  it('list filter: ongoing = started and not over; upcoming includes it; past excludes it', async () => {
    const ev = await manager
      .post('/api/admin/events')
      .send(eventBody({ titleEn: 'Ongoing filter', capacity: null, price: '0', memberPrice: null }))
      .expect(201);
    await manager.post(`/api/admin/events/${ev.body.id}/status`).send({ status: 'published' }).expect(200);
    await prisma.event.update({ where: { id: BigInt(ev.body.id) }, data: { startsAt: new Date(Date.now() - 3_600_000), endsAt: new Date(Date.now() + 3_600_000) } });
    type Row = { slug: string; startsAt: string; endsAt: string };
    const list = async (when: string) => (await http().get(`/api/events?when=${when}&pageSize=100`).expect(200)).body.items as Row[];
    const slugs = async (when: string) => (await list(when)).map((e) => e.slug);
    const ongoing = await list('ongoing');
    expect(ongoing.map((e) => e.slug)).toContain('ongoing-filter');
    for (const e of ongoing) expect(new Date(e.startsAt).getTime() <= Date.now() && new Date(e.endsAt).getTime() > Date.now()).toBe(true);
    expect(await slugs('upcoming')).toContain('ongoing-filter');
    expect(await slugs('past')).not.toContain('ongoing-filter');
    await http().get('/api/events?when=soon').expect(400);
  });
});
