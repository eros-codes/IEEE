import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp, mp4, smsTo } from './helpers';

/**
 * A course announced before it's published: on the site as «به‌زودی» with its whole planned syllabus, nothing to buy,
 * «خبرم کن» for signed-in visitors, and one SMS to them when it's published.
 */
let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, teacher: Agent, s1: Agent, s2: Agent;
const http = () => request(app.getHttpServer());
const meId = async (a: Agent) => (await a.get('/api/auth/me')).body.id as string;
let id: string;
let lessons: string[];
const slug = 'matlab-for-electrical-engineering';

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  teacher = await login(app, '09190000001', { firstNameFa: 'سهیل', lastNameFa: 'شیخ احمدی', email: 'ann-teacher@test.local' });
  s1 = await login(app, '09190000011', { firstNameFa: 'سارا', lastNameFa: 'رحیمی', email: 'ann-s1@test.local' });
  s2 = await login(app, '09190000012', { email: 'ann-s2@test.local' });
  const sp = await admin.post('/api/admin/speakers').send({ fullNameFa: 'دکتر سهیل شیخ احمدی' }).expect(201);
  await prisma.speaker.update({ where: { id: BigInt(sp.body.id) }, data: { userId: BigInt(await meId(teacher)) } });
  await admin
    .post(`/api/admin/users/${await meId(teacher)}/roles`)
    .send({ roleKey: 'instructor' })
    .expect(201);
  const c = await teacher.post('/api/admin/courses').send({ slug, titleFa: 'کاربرد MATLAB در مهندسی برق', titleEn: 'MATLAB for Electrical Engineering' }).expect(201);
  id = c.body.id;
  const cur = await teacher
    .put(`/api/admin/courses/${id}/curriculum`)
    .send({
      sections: [
        { titleFa: 'مبانی', lessons: [{ titleFa: 'محیط نرم‌افزار' }, { titleFa: 'ماتریس‌ها' }] },
        { titleFa: 'Simulink', lessons: [{ titleFa: 'اولین مدل' }] },
      ],
    })
    .expect(200);
  lessons = cur.body.courseSections.flatMap((s: { courseLessons: { id: string }[] }) => s.courseLessons.map((l) => l.id));
});
afterAll(() => app.close());

describe('a course announced before it is published', () => {
  it('a draft is off the site until an admin announces it; instructors may not', async () => {
    await http().get(`/api/courses/${slug}`).expect(404);
    await teacher.post(`/api/admin/courses/${id}/announce`).send({ on: true }).expect(403);
    await admin.post(`/api/admin/courses/${id}/announce`).send({ on: 'yes' }).expect(400);
    await admin.post(`/api/admin/courses/${id}/announce`).send({ on: true }).expect(200);
    const row = await prisma.course.findUniqueOrThrow({ where: { id: BigInt(id) } });
    expect(row.announcedAt).toBeTruthy();
    expect(row.status).toBe('draft');
    expect(await prisma.auditLog.count({ where: { action: 'course.announce', entityId: BigInt(id) } })).toBe(1);
  });

  it('visitors see «به‌زودی»: the whole planned syllabus, in the list, search and sitemap; no review status', async () => {
    const r = await http().get(`/api/courses/${slug}`).expect(200);
    expect(r.body).toMatchObject({ comingSoon: true, delivery: 'video' });
    expect(r.body.status).toBeUndefined();
    expect(r.body.sections.flatMap((s: { lessons: unknown[] }) => s.lessons)).toHaveLength(3);
    const list = await http().get('/api/courses').expect(200);
    expect(list.body.items.find((c: { slug: string }) => c.slug === slug)).toMatchObject({ comingSoon: true });
    // «free» means free to take now, which a course to come isn't
    expect((await http().get('/api/courses?free=true')).body.items.map((c: { slug: string }) => c.slug)).not.toContain(slug);
    expect(JSON.stringify((await http().get('/api/search?q=MATLAB')).body)).toContain(slug);
    expect((await http().get('/api/sitemap')).text).toContain(slug);
  });

  it('nothing to buy before it is published', async () => {
    await s1
      .post(`/api/courses/${slug}/enroll`)
      .send({})
      .expect((r) => expect([400, 404]).toContain(r.status));
    expect(await prisma.enrollment.count({ where: { courseId: BigInt(id) } })).toBe(0);
  });

  it('«خبرم کن»: signed in only, once per person, can be undone', async () => {
    await http().post(`/api/me/courses/${slug}/waitlist`).expect(401);
    expect((await s1.get(`/api/me/courses/${slug}/waitlist`).expect(200)).body).toEqual({ waitlisted: false });
    await s1.post(`/api/me/courses/${slug}/waitlist`).expect(200);
    await s1.post(`/api/me/courses/${slug}/waitlist`).expect(200);
    expect((await s1.get(`/api/me/courses/${slug}/waitlist`)).body).toEqual({ waitlisted: true });
    await s2.post(`/api/me/courses/${slug}/waitlist`).expect(200);
    await s2.delete(`/api/me/courses/${slug}/waitlist`).expect(200);
    expect(await prisma.courseWaitlist.count({ where: { courseId: BigInt(id) } })).toBe(1);
    await s1.post('/api/me/courses/no-such-course/waitlist').expect(404);
  });

  it('the list for admins (names, numbers) and the course instructor (names only, like the students list); counted on the admin page', async () => {
    const r = await admin.get(`/api/admin/courses/${id}/waitlist`).expect(200);
    expect(r.body).toHaveLength(1);
    expect(r.body[0]).toMatchObject({ notifiedAt: null, user: { firstNameFa: 'سارا', phone: '09190000011' } });
    const t = await teacher.get(`/api/admin/courses/${id}/waitlist`).expect(200);
    expect(t.body[0].user.firstNameFa).toBe('سارا');
    expect(t.body[0].user.phone).toBeUndefined();
    expect(t.body[0].user.email).toBeUndefined();
    await s2.get(`/api/admin/courses/${id}/waitlist`).expect(403);
    expect((await admin.get(`/api/admin/courses/${id}`)).body._count.waitlist).toBe(1);
  });

  it('stays on the site while in review; taking it off hides it again', async () => {
    await teacher.post(`/api/admin/lessons/${lessons[0]}/video`).attach('file', mp4(30), 'v.mp4').expect(201);
    await teacher.post(`/api/admin/courses/${id}/submit`).expect(200);
    expect((await http().get(`/api/courses/${slug}`).expect(200)).body.comingSoon).toBe(true);
    await admin.post(`/api/admin/courses/${id}/announce`).send({ on: false }).expect(200);
    await http().get(`/api/courses/${slug}`).expect(404);
    await admin.post(`/api/admin/courses/${id}/announce`).send({ on: true }).expect(200);
  });

  it('publishing: one SMS to those waiting, only ready lessons shown, can be bought; no more «خبرم کن»', async () => {
    await admin.post(`/api/admin/courses/${id}/review`).send({ decision: 'approve' }).expect(200);
    expect(await smsTo(app, '09190000011')).toContain('MATLAB');
    expect(await smsTo(app, '09190000012')).not.toContain('MATLAB'); // left the list
    expect((await prisma.courseWaitlist.findFirstOrThrow({ where: { courseId: BigInt(id) } })).notifiedAt).toBeTruthy();
    const r = await http().get(`/api/courses/${slug}`).expect(200);
    expect(r.body.comingSoon).toBe(false);
    expect(r.body.sections.flatMap((s: { lessons: unknown[] }) => s.lessons)).toHaveLength(1);
    await s2.post(`/api/me/courses/${slug}/waitlist`).expect(400);
    await admin.post(`/api/admin/courses/${id}/announce`).send({ on: true }).expect(400);
    await s1.post(`/api/courses/${slug}/enroll`).send({}).expect(201);
  });
});

describe('an in-person course', () => {
  it('only an admin sets delivery; it shows on the card', async () => {
    const c = await teacher.post('/api/admin/courses').send({ titleFa: 'برق صنعتی و مونتاژ تابلو', delivery: 'in_person' }).expect(201);
    expect(c.body.delivery).toBe('video');
    await admin.put(`/api/admin/courses/${c.body.id}`).send({ titleFa: 'برق صنعتی و مونتاژ تابلو', delivery: 'in_person' }).expect(200);
    await admin.put(`/api/admin/courses/${c.body.id}`).send({ titleFa: 'برق صنعتی و مونتاژ تابلو', delivery: 'online' }).expect(400);
    await admin.post(`/api/admin/courses/${c.body.id}/announce`).send({ on: true }).expect(200);
    const list = await http().get('/api/courses').expect(200);
    expect(list.body.items.find((x: { id: string }) => x.id === c.body.id)).toMatchObject({ comingSoon: true, delivery: 'in_person' });
  });
});
