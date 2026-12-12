import { type INestApplication } from '@nestjs/common';
import { existsSync, utimesSync } from 'node:fs';
import sharp from 'sharp';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { FileGc } from '../src/storage/file-gc.service';
import { login, makeApp } from './helpers';

let app: INestApplication;
let prisma: PrismaService;
let admin: ReturnType<typeof request.agent>;
const http = () => request(app.getHttpServer());
const local = (url: string) => '/tmp/ieee-test-uploads/' + new URL(url).pathname.replace(/^\/files\//, '');
const key = (url: string) => new URL(url).pathname.replace(/^\/files\//, '');
const H = 3_600_000;
const at = (h: number) => new Date(Date.now() + h * H).toISOString();
const png = (color: string) =>
  sharp({ create: { width: 64, height: 40, channels: 3, background: color } })
    .png()
    .toBuffer();
const upload = async (color: string) =>
  (
    await admin
      .post('/api/admin/uploads/image')
      .attach('file', await png(color), 'x.png')
      .expect(201)
  ).body.url as string;
/** pretend the file was uploaded two days ago (older than the sweep's grace period) */
const age = (url: string) => utimesSync(local(url), new Date(Date.now() - 48 * H), new Date(Date.now() - 48 * H));

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
});
afterAll(() => app.close());

describe('unused uploads are swept', () => {
  it('a replaced cover goes; files still in use (cover, picture in the body) and fresh uploads stay', async () => {
    const [oldCover, newCover, inBody, fresh] = [await upload('#a00'), await upload('#0a0'), await upload('#00a'), await upload('#aa0')];
    const post = await admin.post('/api/admin/posts').send({ postType: 'news', titleFa: 'خبر با کاور', bodyFa: '<p>متن</p>', coverUrl: oldCover }).expect(201);
    await admin
      .patch(`/api/admin/posts/${post.body.id}`)
      .send({ coverUrl: newCover, bodyFa: `<p>متن</p><p><img src="${inBody}" alt=""></p>` })
      .expect(200);
    [oldCover, newCover, inBody].forEach(age);

    const gc = app.get(FileGc);
    const dry = await gc.sweep({ dryRun: true });
    expect(dry.orphans).toContain(key(oldCover)); // the audit log still mentions it: logs don't keep files alive
    expect(dry.orphans).not.toEqual(expect.arrayContaining([key(newCover)]));
    expect(dry.orphans).not.toEqual(expect.arrayContaining([key(inBody)]));
    expect(dry.orphans).not.toEqual(expect.arrayContaining([key(fresh)])); // maybe a form not saved yet
    expect(existsSync(local(oldCover))).toBe(true); // a dry run deletes nothing

    await gc.sweep();
    expect(existsSync(local(oldCover))).toBe(false);
    await http().get(new URL(oldCover).pathname).expect(404);
    for (const u of [newCover, inBody, fresh]) expect(existsSync(local(u))).toBe(true);

    // no grace: the unused fresh upload goes too
    await gc.sweep({ graceMs: 0 });
    expect(existsSync(local(fresh))).toBe(false);
    expect(existsSync(local(newCover))).toBe(true);

    // deleting the post frees its files
    await admin.delete(`/api/admin/posts/${post.body.id}`).expect(200);
    [newCover, inBody].forEach(age);
    await gc.sweep();
    for (const u of [newCover, inBody]) expect(existsSync(local(u))).toBe(false);
  });
});

describe('event page: reports and open entry', () => {
  let slug: string;
  let eventId: string;
  it('an open-entry event takes no registrations', async () => {
    const r = await admin
      .post('/api/admin/events')
      .send({
        eventType: 'conference',
        titleFa: 'یول | نشست دوم',
        venueFa: 'تالار خداپناه',
        registrationRequired: false,
        sessions: [{ titleFa: 'نشست دوم', startsAt: at(48), endsAt: at(49.5) }],
      })
      .expect(201);
    ({ slug, id: eventId } = r.body);
    expect(r.body.registrationRequired).toBe(false);
    await admin.post(`/api/admin/events/${eventId}/status`).send({ status: 'published' }).expect(200);

    const pub = await http().get(`/api/events/${slug}`).expect(200);
    expect(pub.body.registration.state).toBe('walk_in');
    const list = await http().get('/api/events?when=upcoming').expect(200);
    expect(list.body.items.find((e: { slug: string }) => e.slug === slug).registration.state).toBe('walk_in');

    const visitor = await login(app, '09140000077', { email: 'walkin@test.local' });
    const reg = await visitor.post(`/api/events/${slug}/register`).send({}).expect(409);
    expect(reg.body.code).toBe('registration_walk_in');
  });

  it('shows its published news reports and albums, nothing else', async () => {
    const published = await admin
      .post('/api/admin/posts')
      .send({ postType: 'news', titleFa: 'گزارش نشست اول', bodyFa: '<p>گزارش</p>', relatedEventId: eventId, status: 'published' })
      .expect(201);
    await admin.post('/api/admin/posts').send({ postType: 'news', titleFa: 'پیش‌نویس گزارش', bodyFa: '<p>x</p>', relatedEventId: eventId }).expect(201);

    const album = await prisma.galleryAlbum.create({ data: { slug: 'yol-1', titleFa: 'نشست اول یول', eventId: BigInt(eventId), status: 'published' } });
    await prisma.galleryPhoto.create({
      data: {
        albumId: album.id,
        urlOriginal: 'http://localhost:3000/files/gallery/a.webp',
        urlMedium: 'http://localhost:3000/files/gallery/m.webp',
        urlThumb: 'http://localhost:3000/files/gallery/t.webp',
        width: 64,
        height: 40,
        status: 'ready',
      },
    });
    await prisma.galleryAlbum.create({ data: { slug: 'yol-draft', titleFa: 'پیش‌نویس', eventId: BigInt(eventId), status: 'draft' } });

    const e = await http().get(`/api/events/${slug}`).expect(200);
    expect(e.body.posts.map((p: { id: string }) => p.id)).toEqual([published.body.id]);
    expect(e.body.albums).toEqual([expect.objectContaining({ slug: 'yol-1', photoCount: 1, coverUrl: 'http://localhost:3000/files/gallery/t.webp' })]);
  });
});
