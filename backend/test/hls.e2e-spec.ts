import { execFileSync } from 'node:child_process';
import { createDecipheriv } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp } from './helpers';

/**
 * Encrypted HLS (VOD_DRIVER=hls): an upload is converted with ffmpeg into AES-128 segments; the playlists are per
 * viewer, the key only for an open playback session of the signed-in account. Needs ffmpeg and ffprobe on PATH
 * (skipped otherwise, with a note).
 */
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
if (!hasFfmpeg) console.warn('hls.e2e-spec: ffmpeg/ffprobe not found — skipped');
const d = hasFfmpeg ? describe : describe.skip;

let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, a: Agent, b: Agent;
const http = () => request(app.getHttpServer());
const meId = async (x: Agent) => BigInt((await x.get('/api/auth/me')).body.id as string);
const path = (url: string) => new URL(url).pathname;
let lessons: string[];
let video: Buffer;

/** A real 4-second 1280×720 clip with sound (ffmpeg's test pattern). */
function makeClip() {
  const dir = mkdtempSync(join(tmpdir(), 'clip-'));
  const out = join(dir, 'clip.mp4');
  execFileSync('ffmpeg', [
    ...['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=24:duration=4'],
    ...['-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', out],
  ]);
  const buf = readFileSync(out);
  rmSync(dir, { recursive: true, force: true });
  return buf;
}

async function waitReady(lessonId: string) {
  for (let i = 0; i < 240; i++) {
    const l = await prisma.courseLesson.findUniqueOrThrow({ where: { id: BigInt(lessonId) } });
    if (l.videoStatus === 'ready' && l.videoAssetId?.startsWith('hls:')) return l;
    if (l.videoStatus === 'failed') throw new Error(`conversion failed: ${l.videoError}`);
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('conversion did not finish');
}

/** master → the 360p variant → its key line and first segment. */
async function walk(agent: Agent, url: string) {
  const master = await agent.get(path(url)).expect(200);
  expect(master.headers['content-type']).toContain('mpegurl');
  const variants = master.text.split('\n').filter((l) => l.startsWith('http'));
  const v = await agent.get(path(variants[0])).expect(200);
  const keyLine = v.text.split('\n').find((l) => l.startsWith('#EXT-X-KEY'))!;
  const keyUrl = /URI="([^"]+)"/.exec(keyLine)![1];
  const iv = /IV=0x([0-9a-f]+)/i.exec(keyLine)![1];
  const seg = v.text.split('\n').find((l) => l.includes('/files/hls/'))!;
  return { master, variants, keyUrl, iv, seg };
}

d('encrypted HLS', () => {
  beforeAll(async () => {
    video = makeClip();
    app = await makeApp({ VOD_DRIVER: 'hls' });
    prisma = app.get(PrismaService);
    admin = await login(app, '09140000000');
    a = await login(app, '09190000051', { email: 'ha@test.local' });
    b = await login(app, '09190000052', { email: 'hb@test.local' });
    const c = await admin.post('/api/admin/courses').send({ titleFa: 'دورهٔ آزمایشی HLS', titleEn: 'HLS Test', level: 'beginner' }).expect(201);
    const cur = await admin
      .put(`/api/admin/courses/${c.body.id}/curriculum`)
      .send({ sections: [{ titleFa: 'بخش', lessons: [{ titleFa: 'پیش‌نمایش', isFreePreview: true }, { titleFa: 'درس پولی' }] }] })
      .expect(200);
    lessons = cur.body.courseSections[0].courseLessons.map((l: { id: string }) => l.id);
    await prisma.course.update({ where: { id: BigInt(c.body.id) }, data: { status: 'published', publishedAt: new Date() } });
    await prisma.enrollment.create({ data: { courseId: BigInt(c.body.id), userId: await meId(a), status: 'active' } });
  }, 120_000);
  afterAll(() => app?.close());

  it('an upload is converted: processing, then ready with 360p and 720p (no 1080p from a 720p source)', async () => {
    for (const id of lessons) {
      const r = await admin.post(`/api/admin/lessons/${id}/video`).attach('file', video, 'clip.mp4').expect(201);
      expect(r.body.videoStatus).toBe('processing');
    }
    for (const id of lessons) await waitReady(id);
    const asset = await prisma.hlsAsset.findFirstOrThrow({ where: { lessonId: BigInt(lessons[1]) } });
    expect(asset.status).toBe('ready');
    expect((asset.renditions as { name: string }[]).map((r) => r.name)).toEqual(['360p', '720p']);
    expect(asset.sourceKey).toBeNull(); // the MP4 is gone
    expect(asset.keyEnc).toMatch(/^v1:/); // the key itself is encrypted
  }, 180_000);

  it('the student plays it: per-viewer playlists, the key (with their sign-in) decrypts the segments', async () => {
    const p = (await a.get(`/api/lessons/${lessons[1]}/play`).expect(200)).body;
    expect(p.kind).toBe('hls');
    const { variants, keyUrl, iv, seg } = await walk(a, p.url);
    expect(variants).toHaveLength(2);
    const key = (await a.get(path(keyUrl)).buffer(true).parse(binary).expect(200)).body as Buffer;
    expect(key).toHaveLength(16);
    const enc = (await http().get(path(seg)).buffer(true).parse(binary).expect(200)).body as Buffer;
    expect(enc[0] === 0x47 && enc[188] === 0x47).toBe(false); // stored encrypted
    const dec = createDecipheriv('aes-128-cbc', key, Buffer.from(iv, 'hex'));
    const plain = Buffer.concat([dec.update(enc), dec.final()]);
    expect([plain[0], plain[188]]).toEqual([0x47, 0x47]); // MPEG-TS sync bytes
  });

  it('the key: not without the sign-in, not for another account, not from the playlist link, not after a take-over', async () => {
    const p = (await a.get(`/api/lessons/${lessons[1]}/play`).expect(200)).body;
    const { keyUrl } = await walk(a, p.url);
    await http().get(path(keyUrl)).expect(403); // a copied link, no cookie (a downloader)
    await b.get(path(keyUrl)).expect(403); // someone else's account
    await a.get(path(p.url).replace('/master.m3u8', '/key')).expect(403); // the long-lived playlist link can't fetch it
    await a.get(`/api/lessons/${lessons[1]}/play`).expect(200); // another device takes over
    expect((await a.get(path(keyUrl)).expect(403)).body.code).toBe('playback_replaced');
    expect((await a.get(path(p.url)).expect(403)).body.code).toBe('playback_replaced');
  });

  it('a guest watching the free preview gets the key without signing in; not for a paid lesson', async () => {
    const g = (await http().get(`/api/lessons/${lessons[0]}/play`).expect(200)).body;
    const { keyUrl } = await walk(http() as unknown as Agent, g.url);
    await http().get(path(keyUrl)).expect(200);
    await http().get(`/api/lessons/${lessons[1]}/play`).expect(403);
  });

  it('replacing the video converts the new one and removes the old segments', async () => {
    const before = await prisma.hlsAsset.findFirstOrThrow({ where: { lessonId: BigInt(lessons[1]), status: 'ready' } });
    await admin.post(`/api/admin/lessons/${lessons[1]}/video`).attach('file', video, 'clip.mp4').expect(201);
    const l = await waitReady(lessons[1]);
    expect(l.videoAssetId).not.toBe(`hls:${before.id}`);
    expect(await prisma.hlsAsset.count({ where: { id: before.id } })).toBe(0);
    await http().get(`/files/hls/${before.id}/360p/seg_00000.ts`).expect(404);
  }, 180_000);

  it('a file that is not a playable video fails the lesson with a message', async () => {
    const fake = Buffer.concat([video.subarray(0, 64), Buffer.alloc(2048, 1)]);
    const r = await admin.post(`/api/admin/courses`).send({ titleFa: 'دورهٔ خراب', titleEn: 'Broken HLS', level: 'beginner' }).expect(201);
    const cur = await admin
      .put(`/api/admin/courses/${r.body.id}/curriculum`)
      .send({ sections: [{ titleFa: 'بخش', lessons: [{ titleFa: 'درس' }] }] })
      .expect(200);
    const id = cur.body.courseSections[0].courseLessons[0].id;
    await admin.post(`/api/admin/lessons/${id}/video`).attach('file', fake, 'bad.mp4').expect(201);
    let l = await prisma.courseLesson.findUniqueOrThrow({ where: { id: BigInt(id) } });
    for (let i = 0; i < 80 && l.videoStatus === 'processing'; i++) {
      await new Promise((r) => setTimeout(r, 250));
      l = await prisma.courseLesson.findUniqueOrThrow({ where: { id: BigInt(id) } });
    }
    expect(l.videoStatus).toBe('failed');
    expect(l.videoError).toContain('تبدیل ویدیو ناموفق');
  }, 60_000);
});

/** supertest parser: the body as one Buffer (key and segments are binary). */
function binary(res: request.Response, cb: (e: Error | null, b: Buffer) => void) {
  const chunks: Buffer[] = [];
  const stream = res as unknown as NodeJS.ReadableStream;
  stream.on('data', (c: Buffer) => chunks.push(c));
  stream.on('end', () => cb(null, Buffer.concat(chunks)));
}
