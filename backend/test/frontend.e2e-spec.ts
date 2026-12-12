import './frontend-env';
import { type INestApplication } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import request from 'supertest';
import { scheduledAt, tagsForRoute } from '../src/frontend/revalidate.rules';
import { JobsService } from '../src/jobs/jobs.service';
import { login, makeApp, wait } from './helpers';

let app: INestApplication;
let admin: ReturnType<typeof request.agent>;
let site: Server;
const calls: { headers: IncomingHttpHeaders; body: string }[] = [];
let siteStatus = 200;
const http = () => request(app.getHttpServer());
const SECRET = process.env.FRONTEND_REVALIDATE_SECRET!;

/** What the Next route handler does with the signature header. */
function verify(header: string | undefined, body: string) {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header ?? '');
  if (!m || Math.abs(Date.now() / 1000 - Number(m[1])) > 300) return false;
  const want = createHmac('sha256', SECRET).update(`${m[1]}.${body}`).digest();
  return timingSafeEqual(want, Buffer.from(m[2], 'hex'));
}
const tagsSent = () => calls.flatMap((c) => (JSON.parse(c.body) as { tags: string[] }).tags);
async function settle() {
  await wait(1800); // debounce window
  await app.get(JobsService).drain();
}

beforeAll(async () => {
  site = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      calls.push({ headers: req.headers, body });
      res.statusCode = siteStatus;
      res.end('{}');
    });
  });
  await new Promise<void>((r) => site.listen(39871, '127.0.0.1', r));
  app = await makeApp();
  admin = await login(app, '09140000000');
});
afterAll(async () => {
  await app.close();
  await new Promise((r) => site.close(r));
});

describe('route → cache tags', () => {
  it('maps admin content routes, skips private ones', () => {
    expect(tagsForRoute('/api/admin/posts/:id')).toEqual(['posts']);
    expect(tagsForRoute('/api/admin/events/:id/speakers')).toEqual(['events']);
    expect(tagsForRoute('/api/admin/events/:id')).toEqual(['events', 'gallery']); // album pages link to the event
    expect(tagsForRoute('/api/admin/events/:id/archive')).toEqual(['events', 'gallery']);
    expect(tagsForRoute('/api/admin/events/:id/staff')).toEqual([]);
    expect(tagsForRoute('/api/admin/courses/:id/exam')).toEqual([]);
    expect(tagsForRoute('/api/admin/speakers/:id')).toEqual(['speakers', 'events', 'courses']);
    expect(tagsForRoute('/api/admin/users/:id/roles')).toEqual([]);
    expect(tagsForRoute('/api/events/:slug/register')).toEqual([]);
  });
  it('future publish dates are scheduled, past ones are not', () => {
    const now = Date.now();
    expect(scheduledAt({ publishedAt: new Date(now + 3_600_000).toISOString() }, now)).toBe(now + 3_600_000);
    expect(scheduledAt({ publishedAt: new Date(now - 1000).toISOString() }, now)).toBeNull();
    expect(scheduledAt(null, now)).toBeNull();
  });
});

describe('revalidation calls', () => {
  it('a content change sends one signed, debounced call', async () => {
    calls.length = 0;
    await admin.post('/api/admin/post-categories').send({ postType: 'news', nameFa: 'اخبار شاخه' }).expect(201);
    await admin.post('/api/admin/post-categories').send({ postType: 'blog', nameFa: 'آموزش‌ها' }).expect(201);
    await settle();
    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0].body)).toEqual({ tags: ['posts'] });
    expect(verify(calls[0].headers['x-ieee-signature'] as string, calls[0].body)).toBe(true);
    expect(verify(calls[0].headers['x-ieee-signature'] as string, '{"tags":["events"]}')).toBe(false);
  });

  it('several kinds in one window are merged', async () => {
    calls.length = 0;
    await admin.post('/api/admin/useful-links').send({ titleFa: 'سایت IEEE', url: 'https://ieee.org' }).expect(201);
    await admin.post('/api/admin/speakers').send({ fullNameFa: 'دکتر نمونه' }).expect(201);
    await settle();
    expect(calls).toHaveLength(1);
    expect(tagsSent().sort()).toEqual(['courses', 'events', 'site', 'speakers']);
  });

  it('failed requests and private admin routes send nothing', async () => {
    calls.length = 0;
    await admin.post('/api/admin/post-categories').send({ postType: 'nope' }).expect(400);
    const u = await login(app, '09150009911', { email: 'rv@test.local' });
    const me = await u.get('/api/auth/me');
    await admin.post(`/api/admin/users/${me.body.id}/roles`).send({ roleKey: 'content_editor' }).expect(201);
    await settle();
    expect(calls).toHaveLength(0);
  });

  it('a site that is down gets the call again later', async () => {
    calls.length = 0;
    siteStatus = 503;
    await admin.post('/api/admin/post-categories').send({ postType: 'news', nameFa: 'گزارش‌ها' }).expect(201);
    await wait(1800);
    siteStatus = 200;
    await app.get(JobsService).drain();
    expect(calls.length).toBeGreaterThanOrEqual(2);
    expect(calls.every((c) => JSON.parse(c.body).tags[0] === 'posts')).toBe(true);
  });
});

describe('sitemap', () => {
  it('lists published content only', async () => {
    const draft = await admin.post('/api/admin/posts').send({ postType: 'news', titleFa: 'پیش‌نویس محرمانه', bodyFa: '<p>متن</p>' }).expect(201);
    const pub = await admin.post('/api/admin/posts').send({ postType: 'news', titleFa: 'خبر منتشرشده', bodyFa: '<p>متن</p>' }).expect(201);
    await admin.patch(`/api/admin/posts/${pub.body.id}`).send({ status: 'published' }).expect(200);
    const r = await http().get('/api/sitemap').expect(200);
    expect(r.headers['cache-control']).toContain('max-age=300');
    const slugs = r.body.posts.map((p: { slug: string }) => p.slug);
    expect(slugs).toContain(pub.body.slug);
    expect(slugs).not.toContain(draft.body.slug);
    for (const k of ['events', 'courses', 'publications', 'issues', 'episodes', 'albums', 'elections', 'categories', 'tags']) expect(Array.isArray(r.body[k])).toBe(true);
    expect(JSON.stringify(r.body)).not.toMatch(/"id"/);
    // other specs count posts in the shared test database
    for (const id of [draft.body.id, pub.body.id]) await admin.delete(`/api/admin/posts/${id}`).expect(200);
  });
});
