/**
 * Pre-launch (P0) fixes:
 *  - instructor payouts: a double click can't pay the same sales twice; "paid" and "cancel" can't both win;
 *    the recorded amount is the transferred one, and a sale refunded on a draft becomes a clawback
 *  - SMS after payments are sent after the commit, never while the payment row is locked
 * (exam answer key: phase4.e2e-spec; tab-race refresh: hardening.e2e-spec)
 */
import type { INestApplication } from '@nestjs/common';
import { Client } from 'pg';
import request from 'supertest';
import { smsTo, login, makeApp } from './helpers';
import { PiiService } from '../src/common/pii.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RbacService } from '../src/rbac/rbac.service';
import { SmsService } from '../src/notify/sms.service';

type Agent = Awaited<ReturnType<typeof login>>;
let app: INestApplication;
let prisma: PrismaService;
let finance: Agent;
let seq = 0;
const http = () => request(app.getHttpServer());

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  finance = await login(app, '09390000001', { firstNameFa: 'مالی', lastNameFa: 'آزمون' });
  const me = BigInt((await finance.get('/api/auth/me').expect(200)).body.id);
  const role = await prisma.role.findUniqueOrThrow({ where: { roleKey: 'super_admin' } });
  await prisma.userRole.create({ data: { userId: me, roleId: role.id } });
  app.get(RbacService).invalidate();
});
afterAll(async () => {
  await prisma?.userRole.deleteMany({ where: { user: { phone: '09390000001' } } });
  await app?.close();
});

/** An instructor with a payable sale per buyer (course draft: invisible to other suites). */
async function instructorWithSales(sales: number, share = 40) {
  const n = ++seq;
  const iban = app.get(PiiService).encrypt('payout_iban', 'IR062960000000100324200001');
  const speaker = await prisma.speaker.create({ data: { fullNameFa: `مدرس آزمون ${n}`, payoutIbanEncrypted: iban, payoutHolderName: 'مدرس' } });
  const course = await prisma.course.create({ data: { slug: `p0-course-${n}-${Date.now()}`, titleFa: `دورهٔ آزمون ${n}`, price: 1_000_000n } });
  const earnings: { id: bigint; enrollmentId: bigint; paymentId: bigint }[] = [];
  for (let i = 0; i < sales; i++) {
    const user = await prisma.user.create({
      data: { phone: `0938${String(n).padStart(3, '0')}${String(i).padStart(4, '0')}`, firstNameFa: 'خریدار', lastNameFa: `${i}`, email: `p0-${n}-${i}-${Date.now()}@test.local` },
    });
    const payment = await prisma.payment.create({
      data: {
        userId: user.id,
        amount: 1_000_000n,
        purpose: 'course',
        status: 'paid',
        paidAt: new Date(),
        refId: `R${n}${i}`,
        gateway: 'mock',
        authority: `A-p0-${n}-${i}-${Date.now()}`,
      },
    });
    const enrollment = await prisma.enrollment.create({
      data: { courseId: course.id, userId: user.id, status: 'active', amount: 1_000_000n, paymentId: payment.id, enrolledAt: new Date() },
    });
    const e = await prisma.instructorEarning.create({
      data: {
        speakerId: speaker.id,
        courseId: course.id,
        enrollmentId: enrollment.id,
        paymentId: payment.id,
        saleAmount: 1_000_000n,
        sharePercent: share,
        amount: (1_000_000n * BigInt(share)) / 100n,
        status: 'available',
        availableAt: new Date(Date.now() - 1000),
      },
    });
    earnings.push({ id: e.id, enrollmentId: enrollment.id, paymentId: payment.id });
  }
  return { speakerId: speaker.id, courseId: course.id, earnings };
}

describe('instructor payouts', () => {
  it('a double click (two creates at once) makes ONE draft; the sales are on it once', async () => {
    const { speakerId } = await instructorWithSales(3);
    const results = await Promise.all([0, 1, 2].map(() => finance.post('/api/admin/payouts').send({ speakerId: speakerId.toString() })));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    for (const r of results.filter((x) => x.status !== 201)) expect(['nothing_available', 'earnings_changed']).toContain(r.body.code);
    const drafts = await prisma.instructorPayout.findMany({ where: { speakerId } });
    expect(drafts).toHaveLength(1);
    expect(drafts[0].amount).toBe(1_200_000n);
    expect(await prisma.instructorEarning.count({ where: { speakerId, payoutId: drafts[0].id } })).toBe(3);
  });

  it('"paid" and "cancel" at the same moment: exactly one wins and the lines match it', async () => {
    for (let round = 0; round < 3; round++) {
      const { speakerId } = await instructorWithSales(2);
      const p = (await finance.post('/api/admin/payouts').send({ speakerId: speakerId.toString() }).expect(201)).body;
      const [paid, cancel] = await Promise.all([
        finance.post(`/api/admin/payouts/${p.id}/paid`).send({ bankReference: `PAYA-${round}` }),
        finance.post(`/api/admin/payouts/${p.id}/cancel`).send({}),
      ]);
      expect([paid.status, cancel.status].sort()).toEqual([200, 400]);
      const final = await prisma.instructorPayout.findUniqueOrThrow({ where: { id: BigInt(p.id) } });
      const lines = await prisma.instructorEarning.findMany({ where: { speakerId } });
      if (final.status === 'paid') expect(lines.every((l) => l.status === 'paid' && l.payoutId === final.id)).toBe(true);
      else {
        expect(final.status).toBe('cancelled');
        expect(lines.every((l) => l.status === 'available' && l.payoutId === null)).toBe(true);
      }
    }
  });

  it('paying twice is refused; a cancelled draft can not be paid', async () => {
    const { speakerId } = await instructorWithSales(1);
    const p = (await finance.post('/api/admin/payouts').send({ speakerId: speakerId.toString() }).expect(201)).body;
    await finance.post(`/api/admin/payouts/${p.id}/paid`).send({ bankReference: 'PAYA-1' }).expect(200);
    expect((await finance.post(`/api/admin/payouts/${p.id}/paid`).send({ bankReference: 'PAYA-2' }).expect(400)).body.code).toBe('bad_status');
    expect((await prisma.instructorPayout.findUniqueOrThrow({ where: { id: BigInt(p.id) } })).bankReference).toBe('PAYA-1');
    const q = await instructorWithSales(1);
    const d = (await finance.post('/api/admin/payouts').send({ speakerId: q.speakerId.toString() }).expect(201)).body;
    await finance.post(`/api/admin/payouts/${d.id}/cancel`).send({}).expect(200);
    await finance.post(`/api/admin/payouts/${d.id}/paid`).send({ bankReference: 'PAYA-3' }).expect(400);
    await finance.post('/api/admin/payouts/999999999/paid').send({ bankReference: 'PAYA-4' }).expect(404);
  });

  it('a sale refunded while on the draft: the payout keeps the transferred amount and a clawback is opened', async () => {
    const { speakerId, earnings } = await instructorWithSales(2);
    const p = (await finance.post('/api/admin/payouts').send({ speakerId: speakerId.toString() }).expect(201)).body;
    expect(p.amount).toBe('800000');
    // finance transfers 800,000 … meanwhile one buyer is refunded
    await finance.post(`/api/admin/payments/${earnings[0].paymentId}/refund`).send({ reason: 'انصراف' }).expect(201);
    expect((await prisma.instructorEarning.findUniqueOrThrow({ where: { id: earnings[0].id } })).status).toBe('reversed');
    const paid = (await finance.post(`/api/admin/payouts/${p.id}/paid`).send({ bankReference: 'PAYA-900' }).expect(200)).body;
    expect(paid.amount).toBe('800000'); // what actually left the bank account
    const claw = await prisma.instructorEarning.findFirstOrThrow({ where: { enrollmentId: earnings[0].enrollmentId, kind: 'clawback' } });
    expect(claw).toMatchObject({ amount: -400_000n, status: 'available', payoutId: null });
    // the next payout nets it: one more sale of 400,000 share → nothing left to pay
    expect((await finance.get('/api/admin/instructors/balances').expect(200)).body.find((b: { speakerId: string }) => b.speakerId === speakerId.toString())).toMatchObject({
      available: '-400000',
    });
  });
});

describe('notifications after the commit', () => {
  it('the "payment done" SMS goes out after the payment row is unlocked', async () => {
    const u = await login(app, '09390000002', { firstNameFa: 'نگار', lastNameFa: 'آزمون' });
    const course = await prisma.course.create({ data: { slug: `p0-sms-${Date.now()}`, titleFa: 'دورهٔ پیامک', status: 'published', publishedAt: new Date(), price: 500_000n } });
    const en = await u.post(`/api/courses/${course.slug}/enroll`).send({}).expect(201);
    const sms = app.get(SmsService);
    const db = new Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    const lockedAtSend: boolean[] = [];
    const orig = sms.notify.bind(sms);
    const spy = jest.spyOn(sms, 'notify').mockImplementation(async (phone: string, text: string) => {
      // another connection tries the payment row: it would block (NOWAIT → error) if the transaction were still open
      const r = await db.query('SELECT id FROM payments WHERE user_id = (SELECT id FROM users WHERE phone = $1) FOR UPDATE NOWAIT', [phone]).then(
        () => false,
        () => true,
      );
      lockedAtSend.push(r);
      return orig(phone, text);
    });
    try {
      await http()
        .get(`/api/payments/callback?Authority=${en.body.payUrl.split('/').pop()}&Status=OK`)
        .expect(302);
    } finally {
      spy.mockRestore();
      await db.end();
      await prisma.course.update({ where: { id: course.id }, data: { status: 'draft', publishedAt: null } });
    }
    expect(lockedAtSend).toEqual([false]);
    expect(await smsTo(app, '09390000002')).toMatch(/دورهٔ «دورهٔ پیامک»/);
  });
});
