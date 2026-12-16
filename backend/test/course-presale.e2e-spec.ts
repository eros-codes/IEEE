import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { CoursesService } from '../src/courses/courses.service';
import { HELD_UNTIL_PUBLISHED } from '../src/courses/presale';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp, mp4, smsTo } from './helpers';

/**
 * Pre-selling a «به‌زودی» course (an admin's choice, with the day it's promised for): bought like any course but
 * nothing to watch until it's published, a full refund on request until then, the instructor's share held until
 * publishing, an SMS to the buyers when the day is moved or has passed, and when it's published.
 */
let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, teacher: Agent, buyer: Agent, other: Agent;
const http = () => request(app.getHttpServer());
const meId = async (a: Agent) => (await a.get('/api/auth/me')).body.id as string;
const pay = (payUrl: string) =>
  http()
    .get(`/api/payments/callback?Authority=${payUrl.split('/').pop()}&Status=OK`)
    .expect(302);
const day = (offset: number) => {
  const d = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date()));
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
let id: string;
let speakerId: string;
const slug = 'presale-power-electronics';

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  teacher = await login(app, '09190000021', { email: 'ps-teacher@test.local' });
  buyer = await login(app, '09190000022', { firstNameFa: 'نیما', lastNameFa: 'کریمی', email: 'ps-buyer@test.local' });
  other = await login(app, '09190000023', { email: 'ps-other@test.local' });
  const sp = await admin.post('/api/admin/speakers').send({ fullNameFa: 'دکتر الکترونیک قدرت' }).expect(201);
  speakerId = sp.body.id;
  await prisma.speaker.update({ where: { id: BigInt(speakerId) }, data: { userId: BigInt(await meId(teacher)) } });
  const c = await admin.post('/api/admin/courses').send({ slug, titleFa: 'الکترونیک قدرت', price: '5000000' }).expect(201);
  id = c.body.id;
  await admin
    .put(`/api/admin/courses/${id}/instructors`)
    .send({ items: [{ speakerId, canEdit: true, revenueSharePercent: 40 }] })
    .expect(200);
  await admin
    .put(`/api/admin/courses/${id}/curriculum`)
    .send({ sections: [{ titleFa: 'مبدل‌ها', lessons: [{ titleFa: 'باک و بوست' }, { titleFa: 'اینورتر' }] }] })
    .expect(200);
});
afterAll(() => app.close());

describe('turning pre-sale on', () => {
  it('only for an admin, a «به‌زودی» video course with a price and a day that has not passed', async () => {
    await admin
      .post(`/api/admin/courses/${id}/presale`)
      .send({ on: true, startsOn: day(30) })
      .expect(400); // not announced yet
    await admin.post(`/api/admin/courses/${id}/announce`).send({ on: true }).expect(200);
    await teacher
      .post(`/api/admin/courses/${id}/presale`)
      .send({ on: true, startsOn: day(30) })
      .expect(403);
    await admin.post(`/api/admin/courses/${id}/presale`).send({ on: true }).expect(400); // no day
    await admin
      .post(`/api/admin/courses/${id}/presale`)
      .send({ on: true, startsOn: day(-1) })
      .expect(400);
    await admin.post(`/api/admin/courses/${id}/presale`).send({ on: true, startsOn: '1405/11/01' }).expect(400);
    const r = await admin
      .post(`/api/admin/courses/${id}/presale`)
      .send({ on: true, startsOn: day(30) })
      .expect(200);
    expect(r.body).toMatchObject({ presale: true });
    expect(new Date(r.body.startsOn).toISOString().slice(0, 10)).toBe(day(30));
    // the price can't go to 0 nor the course become in-person while it's on sale
    await admin.put(`/api/admin/courses/${id}`).send({ titleFa: 'الکترونیک قدرت', price: '0' }).expect(400);
    await admin.put(`/api/admin/courses/${id}`).send({ titleFa: 'الکترونیک قدرت', delivery: 'in_person' }).expect(400);
  });

  it('the page shows it: «به‌زودی», on pre-sale, with its day', async () => {
    const r = await http().get(`/api/courses/${slug}`).expect(200);
    expect(r.body).toMatchObject({ comingSoon: true, presale: true });
    expect(new Date(r.body.startsOn).toISOString().slice(0, 10)).toBe(day(30));
    const list = await http().get('/api/courses').expect(200);
    expect(list.body.items.find((c: { slug: string }) => c.slug === slug)).toMatchObject({ presale: true });
  });
});

describe('buying before it is published', () => {
  it('bought like any course; the SMS says so; nothing to watch yet; the instructor share is held', async () => {
    const en = await buyer.post(`/api/courses/${slug}/enroll`).send({}).expect(201);
    expect(en.body.payUrl).toBeTruthy();
    await pay(en.body.payUrl);
    expect(await smsTo(app, '09190000022')).toContain('پیش‌خرید');
    const page = await buyer.get(`/api/courses/${slug}`).expect(200);
    expect(page.body.myEnrollment).toMatchObject({ status: 'active', refundRequestedAt: null });
    await buyer.get(`/api/me/courses/${slug}`).expect(403); // the player: not before publishing
    const mine = await buyer.get('/api/me/courses').expect(200);
    expect(mine.body.find((m: { course: { slug: string } }) => m.course.slug === slug).course).toMatchObject({ status: 'draft' });
    const share = await prisma.instructorEarning.findFirstOrThrow({ where: { courseId: BigInt(id) } });
    expect(share).toMatchObject({ status: 'pending', amount: 2_000_000n });
    expect(share.availableAt).toEqual(HELD_UNTIL_PUBLISHED);
  });

  it('it stays on the site: «به‌زودی» can no longer be turned off', async () => {
    await admin.post(`/api/admin/courses/${id}/announce`).send({ on: false }).expect(400);
  });

  it('a refund request until it is published: finance sees it, and it can be withdrawn', async () => {
    await other.post(`/api/me/courses/${slug}/refund-request`).send({}).expect(404); // didn't buy
    await buyer.post(`/api/me/courses/${slug}/refund-request`).send({ note: 'دیر شد' }).expect(200);
    expect((await buyer.get(`/api/courses/${slug}`)).body.myEnrollment.refundRequestedAt).toBeTruthy();
    const list = await admin.get('/api/admin/payments?refundRequested=true').expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].enrollments[0]).toMatchObject({ refundRequestNote: 'دیر شد' });
    expect((await admin.get('/api/admin/badges')).body.refunds).toBe(1);
    expect((await admin.get(`/api/admin/courses/${id}`)).body).toMatchObject({ refundRequests: 1, _count: { enrollments: 1 } });
    await buyer.delete(`/api/me/courses/${slug}/refund-request`).expect(200);
    expect((await admin.get('/api/admin/payments?refundRequested=true')).body.items).toHaveLength(0);
  });

  it('finance refunds a request: the enrollment ends and the held share is reversed', async () => {
    const u = await login(app, '09190000024', { email: 'ps-refund@test.local' });
    const en = await u.post(`/api/courses/${slug}/enroll`).send({}).expect(201);
    await pay(en.body.payUrl);
    await u.post(`/api/me/courses/${slug}/refund-request`).send({}).expect(200);
    const p = (await admin.get('/api/admin/payments?refundRequested=true')).body.items[0];
    await admin.post(`/api/admin/payments/${p.id}/refund`).send({ reason: 'درخواست پیش‌خرید' }).expect(201);
    const e = await prisma.enrollment.findFirstOrThrow({ where: { courseId: BigInt(id), userId: BigInt(await meId(u)) } });
    expect(e.status).toBe('refunded');
    expect((await prisma.instructorEarning.findFirstOrThrow({ where: { enrollmentId: e.id } })).status).toBe('reversed');
    expect((await admin.get('/api/admin/payments?refundRequested=true')).body.items).toHaveLength(0);
  });
});

describe('the promised day', () => {
  it('moving it later texts the buyers', async () => {
    await admin
      .post(`/api/admin/courses/${id}/presale`)
      .send({ on: true, startsOn: day(45) })
      .expect(200);
    expect(await smsTo(app, '09190000022')).toContain('موکول شد');
  });

  it('once it has passed: one SMS to the buyers, and the admins see the course as late', async () => {
    await prisma.course.update({ where: { id: BigInt(id) }, data: { startsOn: new Date(`${day(-2)}T00:00:00Z`) } });
    const svc = app.get(CoursesService);
    await Promise.all([svc.remindLate(), svc.remindLate()]);
    expect(await smsTo(app, '09190000022')).toContain('عقب افتاده');
    const sent = (await prisma.course.findUniqueOrThrow({ where: { id: BigInt(id) } })).delayNotifiedAt;
    expect(sent).toBeTruthy();
    await svc.remindLate(); // not again
    expect((await prisma.course.findUniqueOrThrow({ where: { id: BigInt(id) } })).delayNotifiedAt).toEqual(sent);
    expect((await admin.get('/api/admin/badges')).body.courses).toBeGreaterThanOrEqual(1);
  });
});

describe('publishing', () => {
  it("the buyers get an SMS and can watch; the instructor's refund window starts; no more refund requests", async () => {
    await admin
      .post(`/api/admin/lessons/${(await prisma.courseLesson.findFirstOrThrow({ where: { section: { courseId: BigInt(id) } } })).id}/video`)
      .attach('file', mp4(30), 'v.mp4')
      .expect(201);
    await admin.post(`/api/admin/courses/${id}/review`).send({ decision: 'approve' }).expect(200);
    expect(await smsTo(app, '09190000022')).toContain('منتشر شد');
    await buyer.get(`/api/me/courses/${slug}`).expect(200);
    const share = await prisma.instructorEarning.findFirstOrThrow({ where: { courseId: BigInt(id), status: 'pending' } });
    const days = (share.availableAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(13);
    expect(days).toBeLessThan(15);
    await buyer.post(`/api/me/courses/${slug}/refund-request`).send({}).expect(400);
    expect((await http().get(`/api/courses/${slug}`)).body).toMatchObject({ comingSoon: false, presale: false, startsOn: null });
  });
});
