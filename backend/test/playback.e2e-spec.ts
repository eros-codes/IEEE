import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PlaybackService } from '../src/courses/playback.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp, mp4 } from './helpers';

/**
 * Video playback sessions: one stream at a time per student, links tied to the session, the watermark's data,
 * staff previews outside the rule, and what's recorded for spotting shared accounts.
 */
let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, a: Agent, b: Agent;
const http = () => request(app.getHttpServer());
const meId = async (x: Agent) => BigInt((await x.get('/api/auth/me')).body.id as string);
let lessons: string[];

/** The stream path of a playback link (the API runs on the test server, not API_PUBLIC_URL). */
const streamOf = (url: string) => new URL(url).pathname;

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  a = await login(app, '09190000041', { firstNameFa: 'سارا', lastNameFa: 'احمدی', email: 'pa@test.local' });
  b = await login(app, '09190000042', { email: 'pb@test.local' });
  const c = await admin.post('/api/admin/courses').send({ titleFa: 'دورهٔ آزمایشی پخش امن', titleEn: 'Secure Playback Test', level: 'beginner' }).expect(201);
  const cur = await admin
    .put(`/api/admin/courses/${c.body.id}/curriculum`)
    .send({ sections: [{ titleFa: 'بخش اول', lessons: [{ titleFa: 'پیش‌نمایش', isFreePreview: true }, { titleFa: 'درس دوم' }, { titleFa: 'درس سوم' }] }] })
    .expect(200);
  lessons = cur.body.courseSections[0].courseLessons.map((l: { id: string }) => l.id);
  for (const id of lessons) await admin.post(`/api/admin/lessons/${id}/video`).attach('file', mp4(120), 'v.mp4').expect(201);
  await prisma.course.update({ where: { id: BigInt(c.body.id) }, data: { status: 'published', publishedAt: new Date() } });
  for (const s of [a, b]) await prisma.enrollment.create({ data: { courseId: BigInt(c.body.id), userId: await meId(s), status: 'active', amount: 0n } });
});
afterAll(() => app.close());

describe('playback sessions', () => {
  it("a student's playback: a session, a watermark with name, masked phone and code; IP and browser recorded", async () => {
    const r = await a.get(`/api/lessons/${lessons[1]}/play`).set('User-Agent', 'TestBrowser/1.0').expect(200);
    expect(r.body.session.id).toMatch(/^[A-Z2-9]{12}$/);
    expect(r.body.session.code).toBe(r.body.session.id.replace(/(.{4})(?=.)/g, '$1-'));
    expect(r.body.watermark).toEqual({ name: 'سارا احمدی', phone: '0919•••0041' });
    expect(r.body.url).toContain('/media/stream/');
    await http().get(streamOf(r.body.url)).set('Range', 'bytes=0-15').expect(206);
    const row = await prisma.playbackSession.findUniqueOrThrow({ where: { id: r.body.session.id } });
    expect(row).toMatchObject({ limited: true, userAgent: 'TestBrowser/1.0', endedAt: null });
    expect(row.ip).toBeTruthy();
  });

  it('one stream at a time: a second device takes over; the first one’s link, heartbeat and status say so', async () => {
    const first = (await a.get(`/api/lessons/${lessons[1]}/play`).expect(200)).body;
    const second = (await a.get(`/api/lessons/${lessons[2]}/play`).expect(200)).body;
    const old = await http().get(streamOf(first.url)).set('Range', 'bytes=0-15').expect(403);
    expect(old.body.code).toBe('playback_replaced');
    await http().get(streamOf(second.url)).set('Range', 'bytes=0-15').expect(206);
    const hb = await a.post(`/api/me/lessons/${lessons[1]}/progress`).send({ positionSeconds: 10, watchedDelta: 5, sessionId: first.session.id }).expect(409);
    expect(hb.body.code).toBe('playback_replaced');
    expect((await a.get(`/api/me/playback/${first.session.id}`).expect(200)).body.state).toBe('replaced');
    await a.post(`/api/me/lessons/${lessons[2]}/progress`).send({ positionSeconds: 10, watchedDelta: 5, sessionId: second.session.id }).expect(200);
    expect((await a.get(`/api/me/playback/${second.session.id}`).expect(200)).body.state).toBe('open');
    // "play here" on the first device takes it back
    const back = (await a.get(`/api/lessons/${lessons[1]}/play`).expect(200)).body;
    expect((await http().get(streamOf(second.url)).set('Range', 'bytes=0-15').expect(403)).body.code).toBe('playback_replaced');
    await http().get(streamOf(back.url)).set('Range', 'bytes=0-15').expect(206);
  });

  it('two plays at the same moment leave exactly one open', async () => {
    await Promise.all([1, 2, 3, 4].map(() => b.get(`/api/lessons/${lessons[1]}/play`).expect(200)));
    expect(await prisma.playbackSession.count({ where: { userId: await meId(b), endedAt: null } })).toBe(1);
  });

  it("another student's session or another lesson's is refused; another student's status too", async () => {
    const mine = (await a.get(`/api/lessons/${lessons[1]}/play`).expect(200)).body;
    await b.post(`/api/me/lessons/${lessons[1]}/progress`).send({ positionSeconds: 1, watchedDelta: 1, sessionId: mine.session.id }).expect(404);
    await a.post(`/api/me/lessons/${lessons[2]}/progress`).send({ positionSeconds: 1, watchedDelta: 1, sessionId: mine.session.id }).expect(404);
    await b.get(`/api/me/playback/${mine.session.id}`).expect(404);
    await a.post(`/api/me/lessons/${lessons[1]}/progress`).send({ positionSeconds: 1, sessionId: 'bad id' }).expect(400);
  });

  it("staff checking videos aren't limited: two previews stay open, and don't end a student's", async () => {
    const x = (await admin.get(`/api/lessons/${lessons[1]}/play`).expect(200)).body;
    const y = (await admin.get(`/api/lessons/${lessons[2]}/play`).expect(200)).body;
    expect(x.watermark).toBeTruthy(); // staff see their own watermark too
    await http().get(streamOf(x.url)).set('Range', 'bytes=0-15').expect(206);
    await http().get(streamOf(y.url)).set('Range', 'bytes=0-15').expect(206);
    expect((await prisma.playbackSession.findUniqueOrThrow({ where: { id: x.session.id } })).limited).toBe(false);
  });

  it('a guest watching a free preview: no session, no watermark, the link works until it expires', async () => {
    const g = (await http().get(`/api/lessons/${lessons[0]}/play`).expect(200)).body;
    expect(g.session).toBeNull();
    expect(g.watermark).toBeNull();
    await http().get(streamOf(g.url)).set('Range', 'bytes=0-15').expect(206);
  });

  it('an idle playback (no heartbeat or stream for 2 h) is over', async () => {
    const p = (await b.get(`/api/lessons/${lessons[2]}/play`).expect(200)).body;
    await prisma.playbackSession.update({ where: { id: p.session.id }, data: { lastSeenAt: new Date(Date.now() - 3 * 3600_000) } });
    // the service caches answers briefly; a fresh instance's view is what matters here
    (app.get(PlaybackService) as unknown as { cache: Map<string, unknown> }).cache.clear();
    expect((await http().get(streamOf(p.url)).set('Range', 'bytes=0-15').expect(403)).body.code).toBe('link_expired');
    expect((await b.get(`/api/me/playback/${p.session.id}`).expect(200)).body.state).toBe('expired');
  });

  it("an admin stopping an account's playback: link and heartbeat refused (revoked, no take-over)", async () => {
    const p = (await a.get(`/api/lessons/${lessons[2]}/play`).expect(200)).body;
    expect(await app.get(PlaybackService).revokeAll(await meId(a))).toBe(1);
    await http().get(streamOf(p.url)).set('Range', 'bytes=0-15').expect(403);
    const hb = await a.post(`/api/me/lessons/${lessons[2]}/progress`).send({ positionSeconds: 1, watchedDelta: 1, sessionId: p.session.id }).expect(409);
    expect(hb.body.code).toBe('playback_revoked');
  });

  it("the stream doesn't let browsers keep the video", async () => {
    const p = (await b.get(`/api/lessons/${lessons[1]}/play`).expect(200)).body;
    const r = await http().get(streamOf(p.url)).set('Range', 'bytes=0-15').expect(206);
    expect(r.headers['cache-control']).toBe('private, no-store');
  });
});
