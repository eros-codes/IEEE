import { type INestApplication } from '@nestjs/common';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import request from 'supertest';
import { AttachmentsService } from '../src/courses/attachments.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { PrivateStorage, StorageService } from '../src/storage/storage.service';
import { login, makeApp, mp4 } from './helpers';

/**
 * Video security, phase 3: lesson attachments in private storage (only for the signed-in student, the course's
 * staff or a free-preview lesson), the account behind a watermark code, accounts that look shared, and stopping /
 * blocking them.
 */
let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, a: Agent, b: Agent;
const http = () => request(app.getHttpServer());
const meId = async (x: Agent) => BigInt((await x.get('/api/auth/me')).body.id as string);
let courseId: bigint;
let lessons: string[];
const PDF = Buffer.from('%PDF-1.7\nslides of the lesson');

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  a = await login(app, '09190000051', { firstNameFa: 'مینا', lastNameFa: 'کریمی', email: 'aa@test.local' });
  b = await login(app, '09190000052', { email: 'ab@test.local' });
  const c = await admin.post('/api/admin/courses').send({ titleFa: 'دورهٔ آزمایشی پیوست امن', titleEn: 'Secure Files Test', level: 'beginner' }).expect(201);
  courseId = BigInt(c.body.id);
  const cur = await admin
    .put(`/api/admin/courses/${c.body.id}/curriculum`)
    .send({ sections: [{ titleFa: 'بخش اول', lessons: [{ titleFa: 'پیش‌نمایش', isFreePreview: true }, { titleFa: 'درس پولی' }] }] })
    .expect(200);
  lessons = cur.body.courseSections[0].courseLessons.map((l: { id: string }) => l.id);
  for (const id of lessons) await admin.post(`/api/admin/lessons/${id}/video`).attach('file', mp4(60), 'v.mp4').expect(201);
  await prisma.course.update({ where: { id: courseId }, data: { status: 'published', publishedAt: new Date() } });
  await prisma.enrollment.create({ data: { courseId, userId: await meId(a), status: 'active', amount: 0n } });
});
afterAll(() => app.close());

describe('lesson attachments', () => {
  let attId: string;
  let ref: string;

  it('an upload goes to private storage; its reference is not a link', async () => {
    const up = await admin.post('/api/admin/uploads/attachment').attach('file', PDF, 's.pdf').expect(201);
    ref = up.body.url;
    expect(ref).toMatch(/^private:attachments\/\d{4}\/\d{2}\/[A-Za-z0-9_-]{16}\.pdf$/);
    expect(await app.get(PrivateStorage).size(ref.slice(8))).toBe(PDF.length);
    expect(existsSync(join(process.env.LOCAL_STORAGE_DIR!, ref.slice(8)))).toBe(false); // nothing public
    const r = await admin.post(`/api/admin/lessons/${lessons[1]}/attachments`).send({ title: 'اسلایدهای جلسهٔ اول', fileUrl: ref }).expect(201);
    attId = r.body.id;
    expect(r.body.sizeBytes).toBe(String(PDF.length));
  });

  it('a public URL, a made-up reference or a file that was never uploaded is refused', async () => {
    const send = (fileUrl: string) => admin.post(`/api/admin/lessons/${lessons[1]}/attachments`).send({ title: 'x پیوست', fileUrl });
    await send('https://evil.example/x.pdf').expect(400);
    await send('private:attachments/../videos/2026/01/AAAAAAAAAAAAAAAA.mp4').expect(400);
    await send('private:attachments/2026/01/AAAAAAAAAAAAAAAA.pdf').expect(400); // well-formed, but not stored
  });

  it('the enrolled student downloads it under its title; the player page has no file link', async () => {
    const page = await a.get(`/api/me/courses/${(await prisma.course.findUniqueOrThrow({ where: { id: courseId } })).slug}`).expect(200);
    const att = page.body.sections[0].lessons[1].lessonAttachments[0];
    expect(att).toEqual({ id: attId, title: 'اسلایدهای جلسهٔ اول', sizeBytes: String(PDF.length) });
    const r = await a.get(`/api/me/attachments/${attId}`).buffer(true).expect(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.headers['cache-control']).toBe('private, no-store');
    expect(r.headers['content-disposition']).toContain(`filename*=UTF-8''${encodeURIComponent('اسلایدهای جلسهٔ اول.pdf')}`);
    expect(Buffer.from(r.body as Buffer).equals(PDF)).toBe(true);
  });

  it('someone not enrolled gets 404, a guest 401; the course admin can open it', async () => {
    await b.get(`/api/me/attachments/${attId}`).expect(404);
    await http().get(`/api/me/attachments/${attId}`).expect(401);
    await admin.get(`/api/me/attachments/${attId}`).expect(200);
  });

  it("a free-preview lesson's attachment is for any signed-in visitor", async () => {
    const up = await admin.post('/api/admin/uploads/attachment').attach('file', PDF, 'p.pdf').expect(201);
    const r = await admin.post(`/api/admin/lessons/${lessons[0]}/attachments`).send({ title: 'نمونهٔ رایگان', fileUrl: up.body.url }).expect(201);
    await b.get(`/api/me/attachments/${r.body.id}`).expect(200);
    await http().get(`/api/me/attachments/${r.body.id}`).expect(401);
  });

  it('attachments from before v31 (public storage) are moved to private storage on start-up', async () => {
    const storage = app.get(StorageService);
    const key = storage.newKey('attachments', 'pdf');
    const file = join(process.env.LOCAL_STORAGE_DIR!, key);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, PDF);
    const legacy = await prisma.lessonAttachment.create({ data: { lessonId: BigInt(lessons[1]), title: 'قدیمی', fileUrl: storage.url(key) } });
    expect(await app.get(AttachmentsService).moveLegacy()).toBe(1);
    const row = await prisma.lessonAttachment.findUniqueOrThrow({ where: { id: legacy.id } });
    expect(row.fileUrl).toBe(`private:${key}`);
    expect(existsSync(file)).toBe(false);
    await a.get(`/api/me/attachments/${legacy.id}`).expect(200);
  });
});

describe('watermark code, suspicious accounts, revoke and block', () => {
  let code: string;
  let aId: bigint;

  it('the admin finds the account and the playback behind a watermark code (logged); a student may not', async () => {
    aId = await meId(a);
    const p = (await a.get(`/api/lessons/${lessons[1]}/play`).set('User-Agent', 'Phone/1.0').expect(200)).body;
    code = p.session.code;
    const r = await admin.get(`/api/admin/playback/lookup?code=${code.toLowerCase().replace(/-/g, ' ')}`).expect(200);
    expect(r.body.session).toMatchObject({ code, userAgent: 'Phone/1.0', lesson: { titleFa: 'درس پولی' } });
    expect(r.body.account.user).toMatchObject({ id: String(aId), name: 'مینا کریمی', phone: '09190000051' });
    expect(r.body.account.block).toBeNull();
    expect(await prisma.auditLog.count({ where: { action: 'playback.lookup' } })).toBeGreaterThan(0);
    await admin.get('/api/admin/playback/lookup?code=ZZZZ-ZZZZ-ZZZZ').expect(404);
    await admin.get('/api/admin/playback/lookup?code=short-code!').expect(400);
    await a.get(`/api/admin/playback/lookup?code=${code}`).expect(403);
  });

  it('an account played from many networks and browsers is listed as suspicious, with the reasons', async () => {
    const lesson = BigInt(lessons[1]);
    const ips = ['5.120.1.1', '37.98.2.2', '91.99.3.3', '151.240.4.4', '2a01:5ec0:1000:1::1'];
    for (const [i, ip] of ips.entries())
      await prisma.playbackSession.create({ data: { id: `TESTSUSP${i}AAA`, userId: aId, lessonId: lesson, courseId, limited: true, ip, userAgent: `Browser/${i}` } });
    const r = await admin.get('/api/admin/playback/suspicious?hours=24').expect(200);
    const of = (id: bigint) => r.body.items.find((x: { user: { id: string } }) => x.user.id === String(id));
    const row = of(aId);
    expect(row.networks).toBeGreaterThanOrEqual(5);
    expect(row.reasons).toEqual(expect.arrayContaining(['networks', 'ips', 'devices']));
    expect(of(await meId(b))).toBeUndefined();
    await admin.get('/api/admin/playback/suspicious?hours=5').expect(400);
  });

  it('revoke ends the open playbacks: the player is told to stop', async () => {
    const p = (await a.get(`/api/lessons/${lessons[1]}/play`).expect(200)).body;
    const r = await admin.post(`/api/admin/playback/users/${aId}/revoke`).expect(200);
    expect(r.body.ended).toBeGreaterThanOrEqual(1);
    const hb = await a.post(`/api/me/lessons/${lessons[1]}/progress`).send({ positionSeconds: 5, watchedDelta: 5, sessionId: p.session.id }).expect(409);
    expect(hb.body.code).toBe('playback_revoked');
    await a.get(`/api/lessons/${lessons[1]}/play`).expect(200); // not blocked: may start again
  });

  it('block: no paid lessons, no attachments, open playbacks end; free previews still play; unblock restores', async () => {
    const att = await prisma.lessonAttachment.findFirstOrThrow({ where: { lessonId: BigInt(lessons[1]), fileUrl: { startsWith: 'private:' } } });
    await admin.put(`/api/admin/playback/users/${aId}/block`).send({ reason: 'x' }).expect(400); // a reason is required
    const r = await admin.put(`/api/admin/playback/users/${aId}/block`).send({ reason: 'حساب بین چند نفر مشترکه' }).expect(200);
    expect(r.body.ended).toBe(1);
    expect((await a.get(`/api/lessons/${lessons[1]}/play`).expect(403)).body.code).toBe('playback_blocked');
    expect((await a.get(`/api/me/attachments/${att.id}`).expect(403)).body.code).toBe('playback_blocked');
    await a.get(`/api/lessons/${lessons[0]}/play`).expect(200);
    const blocks = (await admin.get('/api/admin/playback/blocks').expect(200)).body;
    expect(blocks[0]).toMatchObject({ user: { id: String(aId) }, reason: 'حساب بین چند نفر مشترکه' });
    expect((await admin.get(`/api/admin/playback/users/${aId}`).expect(200)).body.block.reason).toBe('حساب بین چند نفر مشترکه');
    await a.put(`/api/admin/playback/users/${aId}/block`).send({ reason: 'خودم' }).expect(403);
    await admin.delete(`/api/admin/playback/users/${aId}/block`).expect(200);
    await admin.delete(`/api/admin/playback/users/${aId}/block`).expect(404);
    await a.get(`/api/lessons/${lessons[1]}/play`).expect(200);
    await a.get(`/api/me/attachments/${att.id}`).expect(200);
    const actions = (await prisma.auditLog.findMany({ where: { entityId: aId, action: { startsWith: 'playback.' } }, select: { action: true } })).map((x) => x.action);
    expect(actions).toEqual(expect.arrayContaining(['playback.revoke', 'playback.block', 'playback.unblock']));
  });
});
