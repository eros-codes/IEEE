import { type INestApplication } from '@nestjs/common';
import { existsSync } from 'node:fs';
import sharp from 'sharp';
import request from 'supertest';
import { JobsService } from '../src/jobs/jobs.service';
import { mailOutbox } from '../src/notify/mail.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp, mp4 } from './helpers';

let app: INestApplication;
let prisma: PrismaService;
let admin: ReturnType<typeof request.agent>;
let editor: ReturnType<typeof request.agent>;
let member: ReturnType<typeof request.agent>;
const http = () => request(app.getHttpServer());
const local = (url: string) => '/tmp/ieee-test-uploads/' + new URL(url).pathname.replace(/^\/files\//, '');

/** A JPEG with EXIF (camera + orientation) to prove metadata is stripped. */
const photo = (w = 2400, h = 1600, color = '#0a6') =>
  sharp({ create: { width: w, height: h, channels: 3, background: color } })
    .jpeg()
    .withExif({ IFD0: { Make: 'TestCam', Model: 'GPS-Leaker 3000' } })
    .toBuffer();

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  editor = await login(app, '09150000001', { email: 'editor@test.local' });
  member = await login(app, '09150000002', { email: 'member@test.local' });
  const e = await editor.get('/api/auth/me');
  await admin.post(`/api/admin/users/${e.body.id}/roles`).send({ roleKey: 'content_editor' }).expect(201);
});
afterAll(() => app.close());

describe('uploads', () => {
  it('image → resized WebP without EXIF', async () => {
    const r = await editor
      .post('/api/admin/uploads/image')
      .attach('file', await photo(), 'x.jpg')
      .expect(201);
    expect(r.body.url).toMatch(/\/files\/images\/.+\.webp$/);
    expect(Math.max(r.body.width, r.body.height)).toBe(1600);
    const meta = await sharp(local(r.body.url)).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.exif).toBeUndefined();
  });
  it('pdf and audio by real type; wrong type refused; members cannot upload', async () => {
    const pdf = await editor.post('/api/admin/uploads/pdf').attach('file', Buffer.from('%PDF-1.7\n%test'), 'a.pdf').expect(201);
    expect(pdf.body.url).toMatch(/\.pdf$/);
    const mp3 = await editor
      .post('/api/admin/uploads/audio')
      .attach('file', Buffer.concat([Buffer.from('ID3'), Buffer.alloc(200)]), 'a.mp3')
      .expect(201);
    expect(mp3.body.url).toMatch(/\.mp3$/);
    await editor.post('/api/admin/uploads/pdf').attach('file', Buffer.from('<html>'), 'a.pdf').expect(400);
    await editor.post('/api/admin/uploads/exe').attach('file', Buffer.from('MZ'), 'a.exe').expect(400);
    await member
      .post('/api/admin/uploads/image')
      .attach('file', await photo(10, 10), 'x.jpg')
      .expect(403);
  });
});

describe('posts', () => {
  let newsCat: string;
  it('categories are per type', async () => {
    const c = await editor.post('/api/admin/post-categories').send({ postType: 'news', nameFa: 'رویدادها', nameEn: 'Events' }).expect(201);
    expect(c.body.slug).toBe('events');
    newsCat = c.body.id;
    await editor.post('/api/admin/post-categories').send({ postType: 'blog', nameFa: 'آموزش' }).expect(201);
    const r = await editor.post('/api/admin/posts').send({ postType: 'blog', titleFa: 'x x x', bodyFa: '<p>a</p>', categoryId: newsCat }).expect(400);
    expect(r.body.code).toBe('category_type');
  });

  it('body is sanitized; slug, reading time and tags are made', async () => {
    const body = `<p onclick="steal()">سلام <a href="javascript:alert(1)">بد</a> <a href="https://ieee.org">خوب</a></p><script>alert(1)</script><img src="x" onerror="hack()"><iframe src="https://evil.com/x"></iframe><iframe src="https://www.aparat.com/video/video/embed/abc"></iframe>${'<p>' + 'کلمه '.repeat(600) + '</p>'}`;
    const r = await editor
      .post('/api/admin/posts')
      .send({ postType: 'news', titleFa: 'جشن روز جهانی IEEE برگزار شد', bodyFa: body, categoryId: newsCat, tags: ['رباتیک', 'IEEE Day', 'رباتیک'] })
      .expect(201);
    expect(r.body.slug).toBe('جشن-روز-جهانی-ieee-برگزار-شد');
    expect(r.body.status).toBe('draft');
    expect(r.body.readingMinutes).toBe(3);
    expect(r.body.tags.map((t: { slug: string }) => t.slug).sort()).toEqual(['ieee-day', 'رباتیک']);
    for (const bad of ['onclick', 'javascript:', '<script', 'onerror', 'evil.com']) expect(r.body.bodyFa).not.toContain(bad);
    expect(r.body.bodyFa).toContain('rel="noopener noreferrer nofollow"');
    expect(r.body.bodyFa).toContain('aparat.com');
    // drafts are invisible
    await http()
      .get(`/api/posts/${encodeURIComponent(r.body.slug)}`)
      .expect(404);
    const again = await editor.post('/api/admin/posts').send({ postType: 'news', titleFa: 'جشن روز جهانی IEEE برگزار شد', bodyFa: '<p>دوباره</p>' }).expect(201);
    expect(again.body.slug).toBe('جشن-روز-جهانی-ieee-برگزار-شد-2');
    await editor.post('/api/admin/posts').send({ postType: 'news', slug: again.body.slug, titleFa: 'سه سه سه', bodyFa: '<p>x</p>' }).expect(400);
  });

  it('publish now / schedule in the future; scheduled shows up when its time comes', async () => {
    const list = await editor.get('/api/admin/posts?type=news').expect(200);
    const [a, b] = list.body.items;
    await editor.patch(`/api/admin/posts/${a.id}`).send({ status: 'scheduled' }).expect(400); // no time
    await editor
      .patch(`/api/admin/posts/${a.id}`)
      .send({ status: 'scheduled', publishedAt: new Date(Date.now() - 1000).toISOString() })
      .expect(400);
    await editor
      .patch(`/api/admin/posts/${a.id}`)
      .send({ status: 'scheduled', publishedAt: new Date(Date.now() + 3_600_000).toISOString() })
      .expect(200);
    const pub = await editor.patch(`/api/admin/posts/${b.id}`).send({ status: 'published', isFeatured: true }).expect(200);
    expect(pub.body.publishedAt).toBeTruthy();
    let pubList = await http().get('/api/posts?type=news').expect(200);
    expect(pubList.body.total).toBe(1);
    // time passes
    await prisma.post.update({ where: { id: BigInt(a.id) }, data: { publishedAt: new Date(Date.now() - 60_000) } });
    pubList = await http().get('/api/posts?type=news').expect(200);
    expect(pubList.body.total).toBe(2);
    expect((await http().get('/api/posts?featured=true')).body.total).toBe(1);
    expect((await http().get('/api/posts?tag=' + encodeURIComponent('رباتیک'))).body.total).toBe(1);
    expect((await http().get('/api/posts?category=events')).body.total).toBe(1);
    expect((await http().get('/api/posts?q=' + encodeURIComponent('جشن'))).body.total).toBe(2);
  });

  it('views are counted by the browser beacon, not by reading the article; related posts listed', async () => {
    const list = await http().get('/api/posts?type=news').expect(200);
    const slug = encodeURIComponent(list.body.items[0].slug);
    const before = (await http().get(`/api/posts/${slug}`).expect(200)).body.viewCount;
    expect((await http().get(`/api/posts/${slug}`).expect(200)).body.viewCount).toBe(before); // reads don't count
    await http().post(`/api/posts/${slug}/view`).expect(204);
    await http().post(`/api/posts/${slug}/view`).expect(204);
    await http().post('/api/posts/no-such-post/view').expect(204);
    const r = await http().get(`/api/posts/${slug}`).expect(200);
    expect(r.body.viewCount).toBe(before + 2);
    // the other visible news post fills in even when it's in another category (never the post itself)
    expect(r.body.related.map((x: { slug: string }) => x.slug)).toEqual([list.body.items[1].slug]);
    expect(r.body).not.toHaveProperty('authorId');
    const cats = await http().get('/api/post-categories?type=news').expect(200);
    expect(cats.body.find((c: { slug: string }) => c.slug === 'events').postCount).toBe(1);
    const tags = await http().get('/api/tags').expect(200);
    expect(tags.body[0].postCount).toBeGreaterThan(0);
  });

  it('members cannot write posts; delete removes tags too', async () => {
    await member.post('/api/admin/posts').send({ postType: 'news', titleFa: 'aaa', bodyFa: 'x' }).expect(403);
    const list = await editor.get('/api/admin/posts').expect(200);
    expect(list.body.counts.published).toBe(1);
    await editor.delete(`/api/admin/posts/${list.body.items[0].id}`).expect(200);
  });
});

describe('publications', () => {
  let mag: { id: string; slug: string };
  let pod: { id: string };
  it('magazine issues: draft hidden, published listed, download counted and redirected', async () => {
    mag = (
      await editor
        .post('/api/admin/publications')
        .send({ pubType: 'magazine', nameFa: 'نشریهٔ ولتاژ', nameEn: 'Voltage', externalLinks: { telegram: 'https://t.me/voltage' } })
        .expect(201)
    ).body;
    expect(mag.slug).toBe('voltage');
    await editor
      .post('/api/admin/publications')
      .send({ pubType: 'magazine', nameFa: 'x', externalLinks: { myspace: 'https://x' } })
      .expect(400);
    const pdf = await editor.post('/api/admin/uploads/pdf').attach('file', Buffer.from('%PDF-1.7\n'), 'v.pdf').expect(201);
    const i1 = await editor.post('/api/admin/issues').send({ publicationId: mag.id, issueNumber: 1, titleFa: 'شمارهٔ اول', pdfUrl: pdf.body.url, status: 'published' }).expect(201);
    expect(i1.body.slug).toBe('voltage-1');
    expect(i1.body.publishedAt).toBeTruthy();
    await editor.post('/api/admin/issues').send({ publicationId: mag.id, issueNumber: 2, titleFa: 'شمارهٔ دوم', pdfUrl: pdf.body.url }).expect(201);
    await editor.post('/api/admin/issues').send({ publicationId: mag.id, issueNumber: 1, titleFa: 'تکراری', pdfUrl: pdf.body.url }).expect(409);
    const p = await http().get(`/api/publications/${mag.slug}`).expect(200);
    expect(p.body.items.map((i: { issueNumber: number }) => i.issueNumber)).toEqual([1]);
    expect(p.body.externalLinks.telegram).toBe('https://t.me/voltage');
    await http().get('/api/issues/voltage-2').expect(404);
    const dl = await http().get('/api/issues/voltage-1/download').expect(302);
    expect(dl.headers.location).toBe(pdf.body.url);
    expect((await http().get('/api/issues/voltage-1')).body.downloadCount).toBe(1);
  });
  it('podcast episodes; types cannot be mixed; play counter', async () => {
    pod = (await editor.post('/api/admin/publications').send({ pubType: 'podcast', nameFa: 'پادکست مدار', nameEn: 'Madar Cast' }).expect(201)).body;
    const pdf = await editor.post('/api/admin/uploads/pdf').attach('file', Buffer.from('%PDF-1.7\n'), 'v.pdf').expect(201);
    const r = await editor.post('/api/admin/issues').send({ publicationId: pod.id, issueNumber: 1, titleFa: 'غلط', pdfUrl: pdf.body.url }).expect(400);
    expect(r.body.code).toBe('publication_type');
    const ep = await editor
      .post('/api/admin/episodes')
      .send({
        publicationId: pod.id,
        episodeNumber: 1,
        titleFa: 'قسمت اول: مدارهای مجتمع',
        audioUrl: 'http://localhost:3000/files/audio/x.mp3',
        durationSeconds: 1800,
        guests: 'دکتر مریم کریمی',
        status: 'published',
      })
      .expect(201);
    await http().post(`/api/episodes/${ep.body.slug}/play`).expect(200);
    expect((await http().get(`/api/episodes/${ep.body.slug}`)).body.playCount).toBe(1);
    const all = await http().get('/api/publications').expect(200);
    expect(all.body.map((x: { itemCount: number }) => x.itemCount)).toEqual([1, 1]);
    await editor.delete(`/api/admin/publications/${pod.id}`).expect(400); // still has episodes
    const s = await http()
      .get('/api/search?q=' + encodeURIComponent('مدار'))
      .expect(200);
    expect(s.body.episodes).toHaveLength(1);
    expect(s.body.episodes[0].publication.slug).toBeTruthy(); // the site links to /publications/<pub>/<episode>
  });
});

describe('gallery', () => {
  let album: { id: string; slug: string };
  it('upload → processing → ready with 3 WebP sizes, EXIF gone, raw file deleted', async () => {
    album = (await editor.post('/api/admin/gallery/albums').send({ titleFa: 'IEEE Day 2025', takenAt: '2025-10-07' }).expect(201)).body;
    const up = await editor
      .post(`/api/admin/gallery/albums/${album.id}/photos`)
      .attach('files', await photo(4000, 3000, '#c33'), 'a.jpg')
      .attach('files', await photo(800, 1200, '#33c'), 'b.jpg')
      .attach('files', Buffer.from('not an image at all'), 'evil.jpg')
      .expect(201);
    expect(up.body.queued).toHaveLength(2);
    expect(up.body.rejected).toEqual([{ name: 'evil.jpg', reason: 'file_type' }]);
    const tmpPath = local((await prisma.galleryPhoto.findFirstOrThrow({ where: { albumId: BigInt(album.id) }, orderBy: { id: 'asc' } })).urlOriginal!);
    await app.get(JobsService).drain();
    const a = await editor.get(`/api/admin/gallery/albums/${album.id}`).expect(200);
    expect(a.body.photos.map((p: { status: string }) => p.status)).toEqual(['ready', 'ready']);
    const [big, tall] = a.body.photos;
    expect([big.width, big.height]).toEqual([3200, 2400]);
    expect([tall.width, tall.height]).toEqual([800, 1200]); // never enlarged
    const thumb = await sharp(local(big.urlThumb)).metadata();
    expect([thumb.width, thumb.format, thumb.exif]).toEqual([640, 'webp', undefined]);
    expect((await sharp(local(big.urlOriginal)).metadata()).exif).toBeUndefined();
    expect(existsSync(tmpPath)).toBe(false);
  });
  it('a corrupt image that passes the type check ends up failed, not stuck', async () => {
    const broken = Buffer.concat([(await photo(100, 100)).subarray(0, 300)]); // truncated JPEG
    await editor.post(`/api/admin/gallery/albums/${album.id}/photos`).attach('files', broken, 'c.jpg').expect(201);
    await app.get(JobsService).drain();
    const a = await editor.get(`/api/admin/gallery/albums/${album.id}`).expect(200);
    const failed = a.body.photos.find((p: { status: string }) => p.status === 'failed');
    expect(failed).toBeTruthy();
    await editor.delete(`/api/admin/gallery/photos/${failed.id}`).expect(200);
  });
  it('draft album hidden; publish; cover, reorder, captions', async () => {
    await http().get(`/api/gallery/albums/${album.slug}`).expect(404);
    const a = await editor.get(`/api/admin/gallery/albums/${album.id}`).expect(200);
    const [p1, p2] = a.body.photos;
    await editor.patch(`/api/admin/gallery/albums/${album.id}`).send({ titleFa: 'IEEE Day 2025', status: 'published', coverPhotoId: p2.id }).expect(200);
    await editor
      .put(`/api/admin/gallery/albums/${album.id}/order`)
      .send({ photoIds: [p2.id, p1.id] })
      .expect(200);
    await editor.patch(`/api/admin/gallery/photos/${p1.id}`).send({ captionFa: 'کیک جشن' }).expect(200);
    const pub = await http().get(`/api/gallery/albums/${album.slug}`).expect(200);
    expect(pub.body.photos.map((p: { id: string }) => p.id)).toEqual([p2.id, p1.id]);
    expect(pub.body.coverUrl).toBe(p2.urlMedium);
    expect(pub.body.photos[1].captionFa).toBe('کیک جشن');
    const list = await http().get('/api/gallery/albums').expect(200);
    expect(list.body.items[0].photoCount).toBe(2);
    expect(list.body.items[0].event).toBeNull(); // not tied to an event
    expect(pub.body.event).toBeNull();
    // deleting the cover photo clears the cover and its files
    await editor.delete(`/api/admin/gallery/photos/${p2.id}`).expect(200);
    expect(existsSync(local(p2.urlThumb))).toBe(false);
    expect((await http().get(`/api/gallery/albums/${album.slug}`)).body.coverUrl).toBe(p1.urlThumb);
  });

  it('videos: an uploaded MP4 and an Aparat link, in the same order as the photos; poster; deleted with its file', async () => {
    const clip = (await editor.post('/api/admin/uploads/clip').attach('file', mp4(95), 'clip.mp4').expect(201)).body;
    expect(clip).toMatchObject({ mime: 'video/mp4', durationSeconds: 95 });
    expect(clip.url).toMatch(/\/files\/clips\//);
    await editor.post('/api/admin/uploads/clip').attach('file', Buffer.from('not a video at all'), 'x.mp4').expect(400);
    const poster = (
      await editor
        .post('/api/admin/uploads/image')
        .attach('file', await photo(1280, 720), 'p.jpg')
        .expect(201)
    ).body.url;

    const add = (body: object) => editor.post(`/api/admin/gallery/albums/${album.id}/videos`).send(body);
    expect((await add({}).expect(400)).body.code).toBe('video_source');
    expect((await add({ videoUrl: clip.url, aparatUrl: 'https://www.aparat.com/v/abc12' }).expect(400)).body.code).toBe('video_source');
    expect((await add({ aparatUrl: 'https://evil.example/v/abc12' }).expect(400)).body.code).toBe('bad_aparat');
    expect((await add({ videoUrl: 'https://evil.example/x.mp4' }).expect(400)).body.code).toBe('bad_file'); // only our own uploads
    expect((await add({ videoUrl: poster }).expect(400)).body.code).toBe('bad_file'); // …of the right kind
    const v = (await add({ videoUrl: clip.url, durationSeconds: clip.durationSeconds, posterUrl: poster, captionFa: 'گزارش تصویری' }).expect(201)).body;
    const ap = (await add({ aparatUrl: 'https://www.aparat.com/video/video/embed/videohash/Ab3dE/vt/frame' }).expect(201)).body;
    expect(ap).toMatchObject({ mediaType: 'aparat', aparatHash: 'Ab3dE', videoUrl: null, urlThumb: null });

    const pub = (await http().get(`/api/gallery/albums/${album.slug}`).expect(200)).body;
    expect(pub.photos.map((p: { mediaType: string }) => p.mediaType)).toEqual(['photo', 'video', 'aparat']);
    expect(pub.photos[1]).toMatchObject({ videoUrl: clip.url, durationSeconds: 95, urlThumb: poster, captionFa: 'گزارش تصویری' });
    const list = (await http().get('/api/gallery/albums').expect(200)).body.items.find((x: { id: string }) => x.id === album.id);
    expect(list).toMatchObject({ photoCount: 1, videoCount: 2 });

    // the uploaded file is served with ranges (seeking in the player)
    const part = await http().get(new URL(clip.url).pathname).set('Range', 'bytes=0-15').expect(206);
    expect(part.body.length ?? part.text.length).toBe(16);

    // poster: set on a video, not on a photo; a video without one can't be the cover
    await editor.patch(`/api/admin/gallery/photos/${pub.photos[0].id}`).send({ posterUrl: poster }).expect(400);
    await editor.patch(`/api/admin/gallery/albums/${album.id}`).send({ titleFa: 'IEEE Day 2025', coverPhotoId: ap.id }).expect(400);
    await editor.patch(`/api/admin/gallery/photos/${ap.id}`).send({ posterUrl: poster }).expect(200);
    await editor.patch(`/api/admin/gallery/albums/${album.id}`).send({ titleFa: 'IEEE Day 2025', coverPhotoId: ap.id }).expect(200);

    // a second item playing the same MP4 (an editor added it twice)
    const twin = (await add({ videoUrl: clip.url }).expect(201)).body;
    await editor.delete(`/api/admin/gallery/photos/${v.id}`).expect(200);
    // the poster is still the Aparat video's (and the album cover); the MP4 still plays in the twin
    expect(existsSync(local(poster))).toBe(true);
    expect((await http().get(`/api/gallery/albums/${album.slug}`)).body.coverUrl).toBe(poster);
    expect(existsSync(local(clip.url))).toBe(true);
    await editor.delete(`/api/admin/gallery/photos/${twin.id}`).expect(200);
    expect(existsSync(local(clip.url))).toBe(false); // the last one takes the file with it
    await editor.delete(`/api/admin/gallery/photos/${ap.id}`).expect(200);
    expect((await http().get(`/api/gallery/albums/${album.slug}`)).body.coverUrl).not.toBe(poster);
  });
});

describe('team, achievements, sponsors, speakers', () => {
  it('team grouped and ordered; private fields hidden', async () => {
    const groups = (await editor.get('/api/admin/team-groups').expect(200)).body as { id: string; slug: string }[];
    const council = groups.find((g) => g.slug === 'council')!.id;
    const secretary = groups.find((g) => g.slug === 'secretary')!.id;
    const a = await editor
      .post('/api/admin/team')
      .send({ fullNameFa: 'کیا فرید طالب‌نیا', groupId: council, positionFa: 'رئیس', email: 'kia@test.local', bioFa: 'دانشجوی برق' })
      .expect(201);
    const b = await editor.post('/api/admin/team').send({ fullNameFa: 'سارا احمدی', groupId: council, positionFa: 'نایب‌رئیس' }).expect(201);
    await editor.post('/api/admin/team').send({ fullNameFa: 'رضا موسوی', groupId: secretary, positionFa: 'دبیر آموزش', committeeFa: 'آموزش' }).expect(201);
    expect((await editor.post('/api/admin/team').send({ fullNameFa: 'x y z', groupId: '999999', positionFa: 'عضو' }).expect(400)).body.code).toBe('bad_group');
    await editor.post('/api/admin/team').send({ fullNameFa: 'x y z', teamGroup: 'council', positionFa: 'x' }).expect(400); // the old field is gone
    await editor
      .put('/api/admin/team/order')
      .send({ ids: [b.body.id, a.body.id] })
      .expect(200);
    const t = (await http().get('/api/team').expect(200)).body as { slug: string; onHome: boolean; members: { positionFa: string; bioFa: string | null }[] }[];
    expect(t.map((g) => g.slug)).toEqual(['council', 'secretary']);
    expect(t[0].onHome).toBe(true);
    expect(t[0].members.map((m) => m.positionFa)).toEqual(['نایب‌رئیس', 'رئیس']);
    expect(t[0].members[1].bioFa).toBe('دانشجوی برق');
    expect(t[0].members[1]).not.toHaveProperty('email');
    expect(t[0].members[1]).not.toHaveProperty('userId');
    expect(t[1].members).toHaveLength(1);
  });

  it('team sections: added, renamed, reordered; an empty one is hidden; one with members is not deleted', async () => {
    await editor.post('/api/admin/team-groups').send({ slug: 'Advisors!', nameFa: 'مشاوران' }).expect(400);
    expect((await editor.post('/api/admin/team-groups').send({ slug: 'council', nameFa: 'تکراری' }).expect(409)).body.code).toBe('slug_taken');
    // a heading link needs both its text and its address, and only a site page or http(s)
    expect((await editor.post('/api/admin/team-groups').send({ slug: 'advisors', nameFa: 'مشاوران', linkUrl: '/contact' }).expect(400)).body.code).toBe('group_link');
    await editor.post('/api/admin/team-groups').send({ slug: 'advisors', nameFa: 'مشاوران', linkLabelFa: 'تماس', linkUrl: 'javascript:alert(1)' }).expect(400);
    await editor.post('/api/admin/team-groups').send({ slug: 'advisors', nameFa: 'مشاوران', linkLabelFa: 'تماس', linkUrl: '//evil.example' }).expect(400);
    const g = (
      await editor
        .post('/api/admin/team-groups')
        .send({ slug: ' Advisors ', nameFa: 'مشاوران', introFa: 'استادهایی که کنار شاخه‌اند', linkLabelFa: 'تماس', linkUrl: '/contact', compact: true })
        .expect(201)
    ).body;
    expect(g.slug).toBe('advisors');
    expect(g.sortOrder).toBeGreaterThan(1); // new sections go last
    expect((await http().get('/api/team')).body.map((x: { slug: string }) => x.slug)).not.toContain('advisors'); // nobody in it yet

    const m = (await editor.post('/api/admin/team').send({ fullNameFa: 'دکتر نمونه', groupId: g.id, positionFa: 'مشاور علمی' }).expect(201)).body;
    const ids = ((await editor.get('/api/admin/team-groups')).body as { id: string; slug: string; _count: { teamMembers: number } }[]).map((x) => x.id);
    await editor
      .put('/api/admin/team-groups/order')
      .send({ ids: [g.id, ...ids.filter((x) => x !== g.id)] })
      .expect(200);
    const pub = (await http().get('/api/team')).body as { slug: string; introFa: string; compact: boolean; linkUrl: string }[];
    expect(pub[0]).toMatchObject({ slug: 'advisors', introFa: 'استادهایی که کنار شاخه‌اند', compact: true, linkUrl: '/contact' });

    const del = await editor.delete(`/api/admin/team-groups/${g.id}`).expect(409);
    expect(del.body).toMatchObject({ code: 'group_has_members', details: { members: 1 } });
    // moved to another section → goes to its end, and the empty section can go
    const council = ((await editor.get('/api/admin/team-groups')).body as { id: string; slug: string }[]).find((x) => x.slug === 'council')!.id;
    const moved = (await editor.patch(`/api/admin/team/${m.id}`).send({ fullNameFa: 'دکتر نمونه', groupId: council, positionFa: 'مشاور علمی' }).expect(200)).body;
    const max = await prisma.teamMember.aggregate({ where: { groupId: BigInt(council) }, _max: { sortOrder: true } });
    expect(moved.sortOrder).toBe(max._max?.sortOrder);
    await editor.delete(`/api/admin/team-groups/${g.id}`).expect(200);
    expect(await prisma.auditLog.count({ where: { action: { startsWith: 'team_group.' }, entityId: BigInt(g.id) } })).toBe(2);
    await editor.delete(`/api/admin/team/${m.id}`).expect(200);
  });

  it('achievements + sponsors', async () => {
    await editor.post('/api/admin/achievements').send({ titleFa: 'مقام اول مسابقات رباتیک', rankLabelFa: 'مقام اول', achievedAt: '2025-05-01', isFeatured: true }).expect(201);
    expect((await http().get('/api/achievements?featured=true')).body).toHaveLength(1);
    await editor.post('/api/admin/sponsors').send({ nameFa: 'شرکت الف', tier: 'diamond' }).expect(400);
    const s = await editor.post('/api/admin/sponsors').send({ nameFa: 'شرکت الف', tier: 'gold', website: 'https://example.com' }).expect(201);
    await editor.post('/api/admin/sponsors').send({ nameFa: 'شرکت ب', isActive: false }).expect(201);
    const pub = await http().get('/api/sponsors').expect(200);
    expect(pub.body.map((x: { id: string }) => x.id)).toEqual([s.body.id]);
  });
  it('speakers never expose payout fields', async () => {
    const s = await editor.post('/api/admin/speakers').send({ fullNameFa: 'دکتر علی نوری', headlineFa: 'دانشیار مخابرات' }).expect(201);
    await prisma.speaker.update({ where: { id: BigInt(s.body.id) }, data: { payoutIbanEncrypted: 'v1:secret', payoutHolderName: 'علی نوری' } });
    const pub = await http().get(`/api/speakers/${s.body.id}`).expect(200);
    const list = await editor.get('/api/admin/speakers').expect(200);
    for (const body of [pub.body, list.body]) expect(JSON.stringify(body)).not.toMatch(/payout|v1:secret/);
    await member.get('/api/admin/speakers').expect(403);
  });
});

describe('banners', () => {
  it('one banner at a time: priority, window, countdown ending', async () => {
    await editor
      .post('/api/admin/banners')
      .send({ kind: 'release', titleFa: 'شمارهٔ جدید ولتاژ', countdownTo: new Date(Date.now() + 86_400_000).toISOString() })
      .expect(400);
    await editor.post('/api/admin/banners').send({ kind: 'live', titleFa: 'بدون لینک', buttonLabelFa: 'ببین' }).expect(400);
    await editor.post('/api/admin/banners').send({ kind: 'live', titleFa: 'لینک بد', buttonLabelFa: 'ببین', linkUrl: 'javascript:alert(1)' }).expect(400);
    expect((await http().get('/api/banners/current')).body).toEqual({});
    const low = await editor
      .post('/api/admin/banners')
      .send({ kind: 'release', titleFa: 'شمارهٔ جدید ولتاژ', priority: 200, buttonLabelFa: 'دانلود', linkUrl: '/publications/voltage' })
      .expect(201);
    const high = await editor
      .post('/api/admin/banners')
      .send({ kind: 'deadline', titleFa: 'فراخوان مقاله', priority: 10, countdownTo: new Date(Date.now() + 86_400_000).toISOString(), countdownLabelFa: 'تا پایان مهلت' })
      .expect(201);
    await editor
      .post('/api/admin/banners')
      .send({ kind: 'live', titleFa: 'هنوز نه', priority: 1, showFrom: new Date(Date.now() + 86_400_000).toISOString() })
      .expect(201);
    let cur = await http().get('/api/banners/current').expect(200);
    expect(cur.body.id).toBe(high.body.id);
    expect(cur.body).not.toHaveProperty('priority');
    // countdown reached → next one shows
    await prisma.banner.update({ where: { id: BigInt(high.body.id) }, data: { countdownTo: new Date(Date.now() - 1000) } });
    cur = await http().get('/api/banners/current').expect(200);
    expect(cur.body.id).toBe(low.body.id);
    const adm = await editor.get('/api/admin/banners').expect(200);
    expect(Object.fromEntries(adm.body.map((b: { titleFa: string; state: string }) => [b.titleFa, b.state]))).toEqual({
      'شمارهٔ جدید ولتاژ': 'showing',
      'فراخوان مقاله': 'ended',
      'هنوز نه': 'scheduled',
    });
  });
});

describe('contact inbox', () => {
  let id: string;
  it('public form: needs email or phone, honeypot drops bots, logged-in user linked', async () => {
    await http().post('/api/contact').send({ messageType: 'contact', fullName: 'مهمان', message: 'سلام وقت بخیر، سوال داشتم' }).expect(400);
    const bot = await http()
      .post('/api/contact')
      .send({ messageType: 'contact', fullName: 'bot bot', email: 'b@b.co', message: 'buy cheap stuff now', website: 'http://spam' })
      .expect(201);
    expect(bot.body.id).toBeUndefined();
    await admin
      .put('/api/admin/settings')
      .send({ items: [{ key: 'contact.notify_email', valueFa: 'inbox@ieee.test' }] })
      .expect(200);
    const r = await member
      .post('/api/contact')
      .send({ messageType: 'partnership', fullName: 'علی رضایی', organization: 'شرکت ج', email: 'Ali@Corp.ir', subject: 'حمایت از همایش', message: 'می‌خواهیم اسپانسر همایش شویم' })
      .expect(201);
    id = r.body.id;
    expect(mailOutbox.some((m) => m.to === 'inbox@ieee.test' && m.subject.includes('همکاری'))).toBe(true);
    const row = await prisma.contactMessage.findUniqueOrThrow({ where: { id: BigInt(id) } });
    expect(row.email).toBe('ali@corp.ir');
    expect(row.userId).not.toBeNull();
    expect(await prisma.contactMessage.count()).toBe(1);
  });
  it('content editor has no inbox access; admin replies by email, notes stay internal', async () => {
    await editor
      .get('/api/admin/messages')
      .expect(200)
      .then((r) => expect(r.body.total).toBe(0)); // has a role, sees only referred ones
    await member.get('/api/admin/messages').expect(403);
    const reply = await admin.post(`/api/admin/messages/${id}/replies`).send({ kind: 'reply', body: 'ممنون از پیامتان؛ با شما تماس می‌گیریم.' }).expect(201);
    expect(reply.body.sentAt).toBeTruthy();
    expect(mailOutbox.at(-1)!.to).toBe('ali@corp.ir');
    await admin.post(`/api/admin/messages/${id}/replies`).send({ kind: 'note', body: 'به مالی ارجاع شود' }).expect(201);
    const m = await admin.get(`/api/admin/messages/${id}`).expect(200);
    expect(m.body.status).toBe('in_progress');
    expect(m.body.contactMessageReplies.map((x: { kind: string }) => x.kind)).toEqual(['reply', 'note']);
  });
  it('referral: assignee sees only their messages and can reply', async () => {
    const me = await editor.get('/api/auth/me');
    await admin
      .patch(`/api/admin/messages/${id}`)
      .send({ assignedTo: (await member.get('/api/auth/me')).body.id })
      .expect(400); // not staff
    await admin.patch(`/api/admin/messages/${id}`).send({ assignedTo: me.body.id }).expect(200);
    const list = await editor.get('/api/admin/messages?assigned=me').expect(200);
    expect(list.body.total).toBe(1);
    await editor.post(`/api/admin/messages/${id}/replies`).send({ kind: 'note', body: 'پیگیری شد' }).expect(201);
    await editor.patch(`/api/admin/messages/${id}`).send({ assignedTo: null }).expect(403); // only messages.manage re-assigns
    await editor.patch(`/api/admin/messages/${id}`).send({ status: 'closed' }).expect(200);
    const all = await admin.get('/api/admin/messages').expect(200);
    expect(all.body.counts).toEqual({ closed: 1 });
  });
});

describe('search', () => {
  it('needs 2+ chars; finds albums', async () => {
    await http().get('/api/search?q=a').expect(400);
    const r = await http().get('/api/search?q=ieee').expect(200);
    expect(r.body.albums).toHaveLength(1);
  });
});
