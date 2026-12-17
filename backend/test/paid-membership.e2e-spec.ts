import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp, smsTo } from './helpers';

/**
 * Signing up is free; membership has a one-time fee set by an admin (most of it buys the member's RFID card, a share
 * goes to a charity). An approved request waits for the payment; paying makes the member; a refund ends it. Members
 * approved before a fee existed stay members.
 */
let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, a: Agent, b: Agent;
const http = () => request(app.getHttpServer());
const pay = (payUrl: string) =>
  http()
    .get(`/api/payments/callback?Authority=${payUrl.split('/').pop()}&Status=OK`)
    .expect(302);
const meId = async (x: Agent) => BigInt((await x.get('/api/auth/me')).body.id as string);
/** a pending request (the profile is filled in elsewhere; here only the request matters) */
const request_ = async (x: Agent) => (await prisma.membership.create({ data: { userId: await meId(x), status: 'pending', termsAcceptedAt: new Date() } })).id;

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  a = await login(app, '09190000031', { firstNameFa: 'سارا', email: 'pm-a@test.local' });
  b = await login(app, '09190000032', { firstNameFa: 'امید', email: 'pm-b@test.local' });
});
afterAll(() => app.close());

describe('paid membership', () => {
  it('with no fee, approval alone makes the member (and anyone approved before a fee stays a member)', async () => {
    expect((await http().get('/api/membership/terms').expect(200)).body).toMatchObject({ fee: '0', charityPercent: 0, charityName: null });
    const id = await request_(b);
    await admin.post(`/api/admin/memberships/${id}/approve`).send({}).expect(201);
    expect((await b.get('/api/me/membership')).body).toMatchObject({ status: 'approved', fee: null });
  });

  it('only a reviewer sets the fee; it is public', async () => {
    await a.put('/api/admin/memberships/terms').send({ fee: '3000000', charityPercent: 20 }).expect(403);
    await admin.put('/api/admin/memberships/terms').send({ fee: '500', charityPercent: 20 }).expect(400); // under the gateway's minimum
    await admin.put('/api/admin/memberships/terms').send({ fee: '3000000', charityPercent: 120 }).expect(400);
    await admin.put('/api/admin/memberships/terms').send({ fee: '۳۰۰۰۰۰۰', charityPercent: 20 }).expect(200);
    expect((await http().get('/api/membership/terms')).body).toMatchObject({ fee: '3000000', charityPercent: 20 });
    // members from before the fee are untouched
    expect((await b.get('/api/me/membership')).body.status).toBe('approved');
  });

  it('an approved request waits for the payment, at the fee of the day it was approved', async () => {
    const id = await request_(a);
    await a.post('/api/me/membership/pay').expect(400); // not approved yet
    await admin.post(`/api/admin/memberships/${id}/approve`).send({}).expect(201);
    expect(await smsTo(app, '09190000031')).toContain('حق عضویت را');
    // a price change afterwards doesn't move it
    await admin.put('/api/admin/memberships/terms').send({ fee: '4000000', charityPercent: 10 }).expect(200);
    const m = (await a.get('/api/me/membership')).body;
    expect(m).toMatchObject({ status: 'awaiting_payment', fee: '3000000', charityPercent: 20, paidAt: null });
    await a.post('/api/me/membership').send({ acceptTerms: true }).expect(409); // already approved: just pay
    expect((await admin.get('/api/admin/memberships?status=awaiting_payment')).body.items).toHaveLength(1);

    // a second try at the bank replaces the first
    const first = (await a.post('/api/me/membership/pay').expect(200)).body.payUrl;
    const second = (await a.post('/api/me/membership/pay').expect(200)).body.payUrl;
    expect(second).not.toBe(first);
    const paid = await pay(second);
    expect(paid.headers.location).toContain('/account/membership');
    expect((await a.get('/api/me/membership')).body).toMatchObject({ status: 'approved', payment: { status: 'paid' } });
    expect((await a.get('/api/me/membership')).body.paidAt).toBeTruthy();
    expect(await smsTo(app, '09190000031')).toContain('فعال شد');
    const p = await prisma.payment.findFirstOrThrow({ where: { purpose: 'membership', status: 'paid' } });
    expect(p.amount).toBe(3000000n);
    // the stale attempt can't be paid on top
    await http()
      .get(`/api/payments/callback?Authority=${first.split('/').pop()}&Status=OK`)
      .expect(302);
    expect(await prisma.payment.count({ where: { purpose: 'membership', status: 'paid' } })).toBe(1);
  });

  it('the report: fees collected, the charity share at each member’s own percent, cards still to hand out', async () => {
    await a.get('/api/admin/memberships/report').expect(403);
    const r = (await admin.get('/api/admin/memberships/report').expect(200)).body;
    expect(r).toMatchObject({ paid: 1, total: '3000000', charity: '600000', cardsToIssue: 2, fee: '4000000', charityPercent: 10 });
  });

  it('the RFID card: only for a member, one card per person', async () => {
    const aId = (await a.get('/api/me/membership')).body.id;
    const bId = (await b.get('/api/me/membership')).body.id;
    await a.put(`/api/admin/memberships/${aId}/card`).send({ uid: '04A1B2C3' }).expect(403);
    await admin.put(`/api/admin/memberships/${aId}/card`).send({ uid: 'zz' }).expect(400);
    const r = await admin.put(`/api/admin/memberships/${aId}/card`).send({ uid: '04:a1:b2:c3' }).expect(200);
    expect(r.body).toMatchObject({ cardUid: '04A1B2C3' });
    await admin.put(`/api/admin/memberships/${bId}/card`).send({ uid: '04A1B2C3' }).expect(409);
    expect((await a.get('/api/me/membership')).body.cardIssuedAt).toBeTruthy();
    expect((await admin.get('/api/admin/memberships/report')).body.cardsToIssue).toBe(1);
  });

  it('refunding the fee ends the membership and frees its RFID card; they may apply again', async () => {
    const p = await prisma.payment.findFirstOrThrow({ where: { purpose: 'membership', status: 'paid' } });
    await admin.post(`/api/admin/payments/${p.id}/refund`).send({ reason: 'انصراف' }).expect(201);
    const m = (await a.get('/api/me/membership')).body;
    expect(m).toMatchObject({ status: 'cancelled', adminNote: 'حق عضویت بازگردانده شد', cardIssuedAt: null });
    expect(await prisma.membership.findUniqueOrThrow({ where: { id: BigInt(m.id as string) }, select: { cardUid: true } })).toEqual({ cardUid: null });
    // the card is no one's now: it can go to another member
    const bId = (await b.get('/api/me/membership')).body.id;
    await admin.put(`/api/admin/memberships/${bId}/card`).send({ uid: '04A1B2C3' }).expect(200);
    expect((await admin.get('/api/admin/memberships/report')).body).toMatchObject({ paid: 0, total: '0', charity: '0' });
  });
});
