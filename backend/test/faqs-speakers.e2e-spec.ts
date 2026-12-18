import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp } from './helpers';

/** SEO phase 2: frequently asked questions (panel and public) and a speaker's page (their courses and talks). */
let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, student: Agent;
const http = () => request(app.getHttpServer());

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  student = await login(app, '09190000061', { email: 'faq-s@test.local' });
});
afterAll(() => app.close());

describe('frequently asked questions', () => {
  it('the admin adds, edits, orders and hides them; the site gets the published ones of a page, in order (audited)', async () => {
    const add = (body: object) => admin.post('/api/admin/faqs').send(body);
    const a = (await add({ page: 'courses', questionFa: 'گواهی پایان دوره می‌دید؟', answerFa: 'بله، برای دوره‌هایی که گواهی دارن.' }).expect(201)).body;
    const b = (await add({ page: 'courses', questionFa: 'دوره‌ها دانلود می‌شن؟', answerFa: 'نه، فقط روی سایت پخش می‌شن.' }).expect(201)).body;
    const c = (await add({ page: 'events', questionFa: 'چطور ثبت‌نام کنم؟', answerFa: 'از صفحهٔ همون رویداد.' }).expect(201)).body;
    expect([a.sortOrder, b.sortOrder, c.sortOrder]).toEqual([0, 1, 0]); // each page has its own order

    await admin
      .put('/api/admin/faqs/order')
      .send({ ids: [b.id, a.id] })
      .expect(200);
    let list = (await http().get('/api/faqs?page=courses').expect(200)).body;
    expect(list.map((x: { id: string }) => x.id)).toEqual([b.id, a.id]);
    expect(Object.keys(list[0]).sort()).toEqual(['answerEn', 'answerFa', 'id', 'questionEn', 'questionFa']);

    await admin.patch(`/api/admin/faqs/${b.id}`).send({ page: 'courses', questionFa: b.questionFa, answerFa: b.answerFa, isPublished: false }).expect(200);
    list = (await http().get('/api/faqs?page=courses').expect(200)).body;
    expect(list.map((x: { id: string }) => x.id)).toEqual([a.id]);
    expect((await http().get('/api/faqs?page=events').expect(200)).body).toHaveLength(1);

    await admin.delete(`/api/admin/faqs/${c.id}`).expect(200);
    expect((await http().get('/api/faqs?page=events').expect(200)).body).toHaveLength(0);
    const actions = (await prisma.auditLog.findMany({ where: { entityType: 'faqs' }, select: { action: true } })).map((x) => x.action);
    expect(actions).toEqual(expect.arrayContaining(['faq.create', 'faq.update', 'faq.delete']));
  });

  it('bad input and a page that has no questions are refused; a student may not edit', async () => {
    await admin.post('/api/admin/faqs').send({ page: 'home', questionFa: 'سؤال بی‌صفحه؟', answerFa: 'جواب کافی' }).expect(400);
    await admin.post('/api/admin/faqs').send({ page: 'about', questionFa: 'کو', answerFa: 'جواب کافی' }).expect(400);
    await http().get('/api/faqs?page=home').expect(400);
    await http().get('/api/faqs').expect(400);
    await student.post('/api/admin/faqs').send({ page: 'about', questionFa: 'سؤال دانشجو؟', answerFa: 'جواب دانشجو' }).expect(403);
  });
});

describe("a speaker's page", () => {
  it('lists published courses and public events (several roles in one event together), never drafts or archived events', async () => {
    const me = BigInt((await admin.get('/api/auth/me')).body.id);
    const sp = (await admin.post('/api/admin/speakers').send({ fullNameFa: 'دکتر نمونهٔ سخنران', headlineFa: 'استاد دانشکدهٔ برق', bioFa: 'پژوهشگر الکترونیک قدرت.' }).expect(201))
      .body;
    const speakerId = BigInt(sp.id);
    const course = async (status: string) => {
      const c = await prisma.course.create({ data: { slug: `sp-course-${status}-${Date.now()}`, titleFa: `دورهٔ ${status}`, status, publishedAt: new Date(), createdBy: me } });
      await prisma.courseInstructor.create({ data: { courseId: c.id, speakerId } });
      return c;
    };
    const event = async (status: string, archived = false) => {
      const e = await prisma.event.create({
        data: {
          slug: `sp-event-${status}-${archived}-${Date.now()}`,
          titleFa: `رویداد ${status}`,
          eventType: 'workshop',
          status,
          archivedAt: archived ? new Date() : null,
          startsAt: new Date(),
          endsAt: new Date(),
          createdBy: me,
        },
      });
      return e;
    };
    const published = await course('published');
    await course('draft');
    const talk = await event('published');
    await prisma.eventSpeaker.createMany({
      data: [
        { eventId: talk.id, speakerId, role: 'speaker' },
        { eventId: talk.id, speakerId, role: 'judge' },
      ],
    });
    const hidden = await event('published', true);
    await prisma.eventSpeaker.create({ data: { eventId: hidden.id, speakerId } });
    const draft = await event('draft');
    await prisma.eventSpeaker.create({ data: { eventId: draft.id, speakerId } });

    const r = (await http().get(`/api/speakers/${sp.id}`).expect(200)).body;
    expect(r).toMatchObject({ id: sp.id, fullNameFa: 'دکتر نمونهٔ سخنران', headlineFa: 'استاد دانشکدهٔ برق' });
    expect(r.courses.map((c: { slug: string }) => c.slug)).toEqual([published.slug]);
    expect(r.events).toHaveLength(1);
    expect(r.events[0]).toMatchObject({ slug: talk.slug, roles: ['speaker', 'judge'] });
    expect(r).not.toHaveProperty('payoutIbanEncrypted');

    const sitemap = (await http().get('/api/sitemap').expect(200)).body;
    expect(sitemap.speakers.map((s: { id: string }) => s.id)).toContain(sp.id);

    await prisma.speaker.update({ where: { id: speakerId }, data: { isActive: false } });
    await http().get(`/api/speakers/${sp.id}`).expect(404);
    expect((await http().get('/api/sitemap').expect(200)).body.speakers.map((s: { id: string }) => s.id)).not.toContain(sp.id);
  });
});
