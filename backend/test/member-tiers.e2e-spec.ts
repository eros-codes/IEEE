import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp } from './helpers';

/**
 * Member tiers: every member has an activity tier (blue → silver → gold) an admin sets with a reason, kept as a
 * history. Each tier, and being a graduate (master's or PhD, from the education fixed at approval), has a percent off
 * courses and events, taken off the member price and rounded down to a whole 1,000 toman; a member with both gets the
 * larger one, and an event or a course can opt out. The registration or enrollment records the discount it got.
 */
let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, viewer: Agent, a: Agent, g: Agent, guest: Agent;
const http = () => request(app.getHttpServer());
const meId = async (x: Agent) => BigInt((await x.get('/api/auth/me')).body.id as string);
let aMid: bigint;
const day = 86_400_000;

async function member(x: Agent, degreeLevel = 'bachelor') {
  const userId = await meId(x);
  const fm = await prisma.facultyMajor.findFirstOrThrow();
  await prisma.userEducation.create({
    data: { userId, studentStatus: 'tabriz', facultyId: fm.facultyId, majorId: fm.majorId, degreeLevel, studentId: `40${userId}`, verifiedAt: new Date() },
  });
  return (await prisma.membership.create({ data: { userId, status: 'approved', termsAcceptedAt: new Date(), reviewedAt: new Date() } })).id;
}

async function event(slug: string, data: { price: bigint; memberPrice?: bigint | null; tierDiscount?: boolean }) {
  const createdBy = await meId(admin);
  await prisma.event.create({
    data: {
      slug,
      eventType: 'workshop',
      titleFa: `کارگاه ${slug}`,
      startsAt: new Date(Date.now() + 10 * day),
      endsAt: new Date(Date.now() + 11 * day),
      createdBy,
      status: 'published',
      ...data,
    },
  });
}

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  a = await login(app, '09190000061', { firstNameFa: 'نیما', email: 'tier-a@test.local' });
  g = await login(app, '09190000062', { firstNameFa: 'مهسا', email: 'tier-g@test.local' });
  guest = await login(app, '09190000063', { firstNameFa: 'کیان', email: 'tier-x@test.local' });
  // a panel user who may only look at members
  viewer = await login(app, '09190000064', { firstNameFa: 'ناظر', email: 'tier-v@test.local' });
  // event managers see members (members.view) but don't review them
  await admin
    .post(`/api/admin/users/${await meId(viewer)}/roles`)
    .send({ roleKey: 'event_manager' })
    .expect(201);
  aMid = await member(a);
  await member(g, 'master');
});
afterAll(() => app.close());

describe('member tiers', () => {
  it('a new member is blue; the discounts start at zero and are public', async () => {
    expect((await a.get('/api/me/membership')).body).toMatchObject({ status: 'approved', tier: 'blue', graduate: false, discount: null });
    expect((await g.get('/api/me/membership')).body).toMatchObject({ tier: 'blue', graduate: true, discount: null });
    expect((await http().get('/api/membership/tier-discounts').expect(200)).body).toEqual({ blue: 0, silver: 0, gold: 0, graduate: 0 });
  });

  it('only a reviewer sets the discounts, each 0–100', async () => {
    const body = { blue: 5, silver: 10, gold: 25, graduate: 15 };
    await a.put('/api/admin/memberships/tier-discounts').send(body).expect(403);
    await viewer.put('/api/admin/memberships/tier-discounts').send(body).expect(403);
    await admin
      .put('/api/admin/memberships/tier-discounts')
      .send({ ...body, gold: 120 })
      .expect(400);
    await admin.put('/api/admin/memberships/tier-discounts').send({ blue: 5, silver: 10, gold: 25 }).expect(400); // all four
    expect((await admin.put('/api/admin/memberships/tier-discounts').send(body).expect(200)).body).toEqual(body);
    expect((await a.get('/api/me/membership')).body.discount).toEqual({ kind: 'blue', percent: 5 });
    // a graduate gets the larger of the two
    expect((await g.get('/api/me/membership')).body.discount).toEqual({ kind: 'graduate', percent: 15 });
  });

  it('an admin moves a member between tiers, with a reason, and the history says who and why', async () => {
    await a.put(`/api/admin/memberships/${aMid}/tier`).send({ tier: 'gold', reason: 'عضو شورا' }).expect(403);
    await viewer.put(`/api/admin/memberships/${aMid}/tier`).send({ tier: 'gold', reason: 'عضو شورا' }).expect(403);
    await admin.put(`/api/admin/memberships/${aMid}/tier`).send({ tier: 'gold' }).expect(400); // no reason
    await admin.put(`/api/admin/memberships/${aMid}/tier`).send({ tier: 'platinum', reason: 'عضو شورا' }).expect(400);
    await admin.put(`/api/admin/memberships/${aMid}/tier`).send({ tier: 'blue', reason: 'همان سطح' }).expect(409);
    await admin.put(`/api/admin/memberships/${aMid}/tier`).send({ tier: 'silver', reason: 'کمک در برگزاری دو رویداد' }).expect(200);
    const h = (await admin.put(`/api/admin/memberships/${aMid}/tier`).send({ tier: 'gold', reason: 'عضو شورای مرکزی' }).expect(200)).body;
    expect(h.tier).toBe('gold');
    expect(h.changes).toHaveLength(2);
    expect(h.changes[0]).toMatchObject({ fromTier: 'silver', toTier: 'gold', source: 'admin', reason: 'عضو شورای مرکزی', actor: { firstNameFa: expect.any(String) } });
    expect(h.changes[1]).toMatchObject({ fromTier: 'blue', toTier: 'silver' });
    // a viewer can read it
    expect((await viewer.get(`/api/admin/memberships/${aMid}/tier`).expect(200)).body.tier).toBe('gold');
    expect((await a.get('/api/me/membership')).body).toMatchObject({ tier: 'gold', discount: { kind: 'gold', percent: 25 } });
    // the list filters by tier
    const golds = (await admin.get('/api/admin/memberships?status=approved&tier=gold').expect(200)).body.items;
    expect(golds.map((m: { id: string }) => m.id)).toEqual([aMid.toString()]);
    expect(await prisma.auditLog.count({ where: { action: 'membership.tier', entityId: aMid } })).toBe(2);
  });

  it('only a member has a tier', async () => {
    const userId = await meId(guest);
    const m = await prisma.membership.create({ data: { userId, status: 'pending', termsAcceptedAt: new Date() } });
    await admin.put(`/api/admin/memberships/${m.id}/tier`).send({ tier: 'gold', reason: 'تست' }).expect(400);
    await prisma.membership.delete({ where: { id: m.id } });
  });

  it('an event: the tier percent comes off the member price, rounded down to 1,000 toman, and is recorded', async () => {
    // 2,000,000 rials; members 1,550,000; gold 25% → 1,162,500 → rounded down to 1,160,000
    await event('tier-ev', { price: 2_000_000n, memberPrice: 1_550_000n });
    const q = (await a.post('/api/events/tier-ev/quote').send({}).expect(200)).body;
    expect(q).toMatchObject({ isMember: true, base: '1160000', amount: '1160000', tier: { kind: 'gold', off: '390000' } });
    // a non-member pays the full price, no tier
    const nq = (await guest.post('/api/events/tier-ev/quote').send({}).expect(200)).body;
    expect(nq).toMatchObject({ isMember: false, base: '2000000', tier: null });
    // a discount code comes after the tier discount
    await prisma.discountCode.create({ data: { code: 'TIER10', percentOff: 10, appliesTo: 'all', isActive: true } });
    expect((await a.post('/api/events/tier-ev/quote').send({ discountCode: 'tier10' }).expect(200)).body).toMatchObject({ base: '1160000', amount: '1044000' });
    await a.post('/api/events/tier-ev/register').send({}).expect(201);
    const r = await prisma.eventRegistration.findFirstOrThrow({ where: { event: { slug: 'tier-ev' }, userId: await meId(a) } });
    expect(r).toMatchObject({ amount: 1_160_000n, memberTier: 'gold', tierOff: 390_000n });
  });

  it('a graduate gets the graduate discount; no member price means the tier comes off the price', async () => {
    // 1,000,000 → graduate 15% → 850,000
    await event('tier-ev2', { price: 1_000_000n });
    expect((await g.post('/api/events/tier-ev2/quote').send({}).expect(200)).body).toMatchObject({ base: '850000', tier: { kind: 'graduate', off: '150000' } });
  });

  it('an event that opts out, and a free one, give no tier discount', async () => {
    await event('tier-ev3', { price: 1_000_000n, memberPrice: 800_000n, tierDiscount: false });
    expect((await a.post('/api/events/tier-ev3/quote').send({}).expect(200)).body).toMatchObject({ base: '800000', tier: null });
    await event('tier-ev4', { price: 0n });
    expect((await a.post('/api/events/tier-ev4/quote').send({}).expect(200)).body).toMatchObject({ base: '0', amount: '0', tier: null });
  });

  it('a course: the same discount, recorded on the enrollment', async () => {
    const c = await prisma.course.create({ data: { slug: 'tier-course', titleFa: 'دورهٔ سطح', status: 'published', price: 3_000_000n, publishedAt: new Date() } });
    // silver now: 10% of 3,000,000 = 2,700,000
    await admin.put(`/api/admin/memberships/${aMid}/tier`).send({ tier: 'silver', reason: 'کاهش فعالیت' }).expect(200);
    expect((await a.post('/api/courses/tier-course/quote').send({}).expect(200)).body).toMatchObject({ base: '2700000', tier: { kind: 'silver', off: '300000' } });
    await a.post('/api/courses/tier-course/enroll').send({}).expect(201);
    expect(await prisma.enrollment.findFirstOrThrow({ where: { courseId: c.id } })).toMatchObject({ amount: 2_700_000n, memberTier: 'silver', tierOff: 300_000n });
    // the course opts out: back to the plain price
    await prisma.course.update({ where: { id: c.id }, data: { tierDiscount: false } });
    expect((await a.post('/api/courses/tier-course/quote').send({}).expect(200)).body).toMatchObject({ base: '3000000', tier: null });
  });

  it('applying again after the membership ended starts at blue again (the history says so)', async () => {
    await prisma.membership.update({ where: { id: aMid }, data: { status: 'cancelled' } });
    await prisma.user.update({ where: { id: await meId(a) }, data: { profileCompletedAt: new Date() } });
    // what membership asks for beyond sign-up
    await a.patch('/api/me/profile').send({ nationalCode: '0011122234', birthDate: '2003-01-15' }).expect(200);
    const city = await prisma.city.findFirstOrThrow({ select: { id: true, provinceId: true } });
    await prisma.userResidence.create({ data: { userId: await meId(a), provinceId: city.provinceId, cityId: city.id, address: 'تبریز، خیابان امام', postalCode: '5166616471' } });
    await a.post('/api/me/membership').send({ acceptTerms: true }).expect(201);
    const h = (await admin.get(`/api/admin/memberships/${aMid}/tier`).expect(200)).body;
    expect(h.tier).toBe('blue');
    expect(h.changes[0]).toMatchObject({ fromTier: 'silver', toTier: 'blue', source: 'system' });
  });
});
