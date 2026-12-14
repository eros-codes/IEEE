import { type INestApplication } from '@nestjs/common';
import { existsSync, utimesSync } from 'node:fs';
import sharp from 'sharp';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { FileGc } from '../src/storage/file-gc.service';
import { login, makeApp, mp4 } from './helpers';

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

  it('gallery clips and lesson attachments too: one never saved goes, one in use stays', async () => {
    const clipUp = async () => (await admin.post('/api/admin/uploads/clip').attach('file', mp4(5), 'c.mp4').expect(201)).body.url as string;
    const pdfUp = async () => (await admin.post('/api/admin/uploads/attachment').attach('file', Buffer.from('%PDF-1.7\nslides'), 's.pdf').expect(201)).body.url as string;
    const [usedClip, lostClip, usedPdf, lostPdf] = [await clipUp(), await clipUp(), await pdfUp(), await pdfUp()];
    const album = await admin.post('/api/admin/gallery/albums').send({ titleFa: 'آلبوم ویدیو' }).expect(201);
    await admin.post(`/api/admin/gallery/albums/${album.body.id}/videos`).send({ videoUrl: usedClip }).expect(201);
    const course = await prisma.course.create({ data: { slug: `gc-course-${Date.now()}`, titleFa: 'دوره', status: 'draft' } });
    const section = await prisma.courseSection.create({ data: { courseId: course.id, titleFa: 'بخش', sortOrder: 0 } });
    const lesson = await prisma.courseLesson.create({ data: { sectionId: section.id, titleFa: 'درس', sortOrder: 0 } });
    await admin.post(`/api/admin/lessons/${lesson.id}/attachments`).send({ title: 'اسلاید', fileUrl: usedPdf }).expect(201);
    [usedClip, lostClip, usedPdf, lostPdf].forEach(age);

    const { orphans } = await app.get(FileGc).sweep();
    expect(orphans).toEqual(expect.arrayContaining([key(lostClip), key(lostPdf)]));
    for (const u of [lostClip, lostPdf]) expect(existsSync(local(u))).toBe(false);
    for (const u of [usedClip, usedPdf]) expect(existsSync(local(u))).toBe(true);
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

describe('series: parts without a date yet', () => {
  type Card = { slug: string; seriesOpen: boolean; partsHeld: number; nextSessionAt: string | null };
  const base = { eventType: 'conference', titleFa: 'سری آزمایشی', venueFa: 'تالار خداپناه', registrationRequired: false };
  const make = async (body: object) => {
    const r = await admin.post('/api/admin/events').send(body).expect(201);
    await admin.post(`/api/admin/events/${r.body.id}/status`).send({ status: 'published' }).expect(200);
    return r.body as { id: string; slug: string; eventSessions: { id: string; startsAt: string; endsAt: string }[] };
  };
  const slugs = async (when: string) => ((await http().get(`/api/events?when=${when}&pageSize=50`).expect(200)).body.items as Card[]).map((e) => e.slug);
  let series: Awaited<ReturnType<typeof make>>;
  let soon: string;
  let later: string;

  it('a series is not over after its last scheduled part; it goes after events with a date', async () => {
    series = await make({ ...base, slug: 'series-a', plannedSessions: 3, sessions: [{ titleFa: 'قسمت اول', startsAt: at(-3), endsAt: at(-2) }] });
    soon = (await make({ ...base, titleFa: 'کارگاه فردا', sessions: [{ startsAt: at(24), endsAt: at(26) }] })).slug;
    later = (await make({ ...base, titleFa: 'کارگاه سه روز بعد', sessions: [{ startsAt: at(72), endsAt: at(74) }] })).slug;

    const e = await http().get('/api/events/series-a').expect(200);
    expect(e.body).toMatchObject({ plannedSessions: 3, seriesOpen: true, partsHeld: 1, nextSessionAt: null, registration: { state: 'walk_in' } });
    const upcoming = (await slugs('upcoming')).filter((s) => [soon, later, 'series-a'].includes(s));
    expect(upcoming).toEqual([soon, later, 'series-a']);
    expect(await slugs('ongoing')).toContain('series-a');
    expect(await slugs('past')).not.toContain('series-a');
  });

  it('once the next part has a date the series sorts by it; with every part scheduled it ends with its last one', async () => {
    const next = at(12);
    const keep = series.eventSessions.map((s) => ({ id: s.id, titleFa: 'قسمت اول', startsAt: s.startsAt, endsAt: s.endsAt }));
    const r = await admin
      .put(`/api/admin/events/${series.id}`)
      .send({ ...base, slug: 'series-a', plannedSessions: 3, sessions: [...keep, { titleFa: 'قسمت دوم', startsAt: next, endsAt: at(13) }] })
      .expect(200);
    expect(r.body.seriesOpen).toBe(true);
    const card = ((await http().get('/api/events?when=upcoming&pageSize=50')).body.items as Card[]).find((e) => e.slug === 'series-a')!;
    expect(card).toMatchObject({ partsHeld: 1, nextSessionAt: next });
    expect((await slugs('upcoming')).filter((s) => [soon, 'series-a'].includes(s))).toEqual(['series-a', soon]);

    // all three parts held: an ordinary past event now
    const held = [-30, -20, -10].map((h, i) => ({ titleFa: `قسمت ${i + 1}`, startsAt: at(h), endsAt: at(h + 1) }));
    const done = await admin
      .put(`/api/admin/events/${series.id}`)
      .send({ ...base, slug: 'series-a', plannedSessions: 3, sessions: held })
      .expect(200);
    expect(done.body.seriesOpen).toBe(false);
    expect(await slugs('past')).toContain('series-a');
    expect(await slugs('upcoming')).not.toContain('series-a');
    expect((await http().get('/api/events/series-a')).body.registration.state).toBe('ended');
  });

  it('an event stored without sessions (older data) sorts and shows by its own start', async () => {
    const legacy = await prisma.event.create({
      data: {
        slug: 'legacy-no-sessions',
        eventType: 'competition',
        titleFa: 'مسابقهٔ قدیمی',
        startsAt: new Date(at(-1)),
        endsAt: new Date(at(30)),
        status: 'published',
        createdBy: 1n,
      },
    });
    const cards = (await http().get('/api/events?when=upcoming&pageSize=50')).body.items as Card[];
    expect(cards.find((e) => e.slug === legacy.slug)).toMatchObject({ partsHeld: 0, nextSessionAt: legacy.startsAt.toISOString() });
    const order = cards.map((e) => e.slug).filter((x) => [legacy.slug, soon].includes(x));
    expect(order).toEqual([legacy.slug, soon]); // started an hour ago: before tomorrow's workshop
  });

  it('the number of parts is at least 2 and not below the sessions that exist', async () => {
    const two = [0, 1].map((i) => ({ startsAt: at(100 + i * 24), endsAt: at(101 + i * 24) }));
    expect(
      (
        await admin
          .post('/api/admin/events')
          .send({ ...base, plannedSessions: 1, sessions: two.slice(0, 1) })
          .expect(400)
      ).body.code,
    ).toBeDefined();
    expect(
      (
        await admin
          .post('/api/admin/events')
          .send({ ...base, plannedSessions: 2, sessions: [...two, { startsAt: at(200), endsAt: at(201) }] })
          .expect(400)
      ).body.code,
    ).toBe('planned_sessions');
    // a break isn't a part
    await admin
      .post('/api/admin/events')
      .send({ ...base, plannedSessions: 2, sessions: [...two, { sessionType: 'break', startsAt: at(101), endsAt: at(101.5) }] })
      .expect(201);
  });
});

describe('removing events: delete without history, archive with it', () => {
  const body = (over: object = {}) => ({ eventType: 'workshop', titleFa: 'کارگاه آزمایشی حذف', venueFa: 'کلاس ۲۰۳', sessions: [{ startsAt: at(72), endsAt: at(74) }], ...over });
  const make = async (over: object = {}, publish = true) => {
    const r = await admin.post('/api/admin/events').send(body(over)).expect(201);
    if (publish) await admin.post(`/api/admin/events/${r.body.id}/status`).send({ status: 'published' }).expect(200);
    return r.body as { id: string; slug: string };
  };
  const slugs = async (when: string) => ((await http().get(`/api/events?when=${when}&pageSize=50`).expect(200)).body.items as { slug: string }[]).map((e) => e.slug);

  it('an event with nothing gathered is deleted with its parts; news and albums about it stay, unlinked', async () => {
    const e = await make({ slug: 'to-delete' });
    const post = await admin
      .post('/api/admin/posts')
      .send({ postType: 'news', titleFa: 'خبر رویداد حذفی', bodyFa: '<p>x</p>', relatedEventId: e.id, status: 'published' })
      .expect(201);
    const album = await prisma.galleryAlbum.create({ data: { slug: 'to-delete-album', titleFa: 'آلبوم', eventId: BigInt(e.id), status: 'published' } });
    await prisma.discountCode.create({ data: { code: 'DELME', percentOff: 10, appliesTo: 'one_event', eventId: BigInt(e.id) } });

    const one = await admin.get(`/api/admin/events/${e.id}`).expect(200);
    expect(one.body).toMatchObject({ deletable: true, archivable: false, history: { registrations: 0, certificates: 0 } });
    await admin.delete(`/api/admin/events/${e.id}`).expect(200);

    await admin.get(`/api/admin/events/${e.id}`).expect(404);
    await http().get('/api/events/to-delete').expect(404);
    expect(await prisma.eventSession.count({ where: { eventId: BigInt(e.id) } })).toBe(0);
    expect(await prisma.discountCode.count({ where: { code: 'DELME' } })).toBe(0);
    expect((await prisma.post.findUniqueOrThrow({ where: { id: BigInt(post.body.id) } })).relatedEventId).toBeNull();
    expect((await prisma.galleryAlbum.findUniqueOrThrow({ where: { id: album.id } })).eventId).toBeNull();
    expect(await prisma.auditLog.count({ where: { action: 'event.delete', entityId: BigInt(e.id) } })).toBe(1);
  });

  it('an event with a registration is not deleted; it is archived once over or cancelled, and comes back', async () => {
    const e = await make({ slug: 'to-archive', price: '0' });
    const u = await login(app, '09140000088', { email: 'archive@test.local' });
    await u.post('/api/events/to-archive/register').send({}).expect(201);

    const one = (await admin.get(`/api/admin/events/${e.id}`).expect(200)).body;
    expect(one).toMatchObject({ deletable: false, archivable: false, history: { registrations: 1 } });
    const no = await admin.delete(`/api/admin/events/${e.id}`).expect(409);
    expect(no.body).toMatchObject({ code: 'event_has_history', details: { registrations: 1 } });
    expect(no.body.message).toContain('۱ ثبت‌نام');

    // still coming up: archiving would hide it from people who registered
    expect((await admin.post(`/api/admin/events/${e.id}/archive`).send({ archived: true }).expect(400)).body.code).toBe('event_live');
    await admin.post(`/api/admin/events/${e.id}/status`).send({ status: 'cancelled', message: 'لغو شد' }).expect(200);
    expect((await admin.get(`/api/admin/events/${e.id}`)).body.archivable).toBe(true);
    await admin.post(`/api/admin/events/${e.id}/archive`).send({ archived: true }).expect(200);

    await http().get('/api/events/to-archive').expect(404);
    expect([...(await slugs('past')), ...(await slugs('all'))]).not.toContain('to-archive');
    expect((await admin.get('/api/admin/events?pageSize=100')).body.items.map((x: { slug: string }) => x.slug)).not.toContain('to-archive');
    const archived = (await admin.get('/api/admin/events?archived=true&pageSize=100')).body.items as { slug: string; archivedAt: string }[];
    expect(archived.find((x) => x.slug === 'to-archive')?.archivedAt).toBeTruthy();
    // the person who registered still has the ticket, without a link to a page that's gone
    const mine = (await u.get('/api/me/registrations').expect(200)).body as { event: { slug: string; archivedAt: string | null } }[];
    expect(mine.find((r) => r.event.slug === 'to-archive')?.event.archivedAt).toBeTruthy();

    await admin.post(`/api/admin/events/${e.id}/archive`).send({ archived: false }).expect(200);
    await http().get('/api/events/to-archive').expect(200);
    expect(await prisma.auditLog.count({ where: { action: { in: ['event.archive', 'event.unarchive'] }, entityId: BigInt(e.id) } })).toBe(2);
  });

  it('an album of an archived event no longer links to it', async () => {
    const e = await make({ slug: 'archived-with-album', sessions: [{ startsAt: at(-5), endsAt: at(-4) }] });
    await prisma.galleryAlbum.create({ data: { slug: 'archived-event-album', titleFa: 'آلبوم', eventId: BigInt(e.id), status: 'published' } });
    expect((await http().get('/api/gallery/albums/archived-event-album').expect(200)).body.event).toMatchObject({ slug: 'archived-with-album' });
    await admin.post(`/api/admin/events/${e.id}/archive`).send({ archived: true }).expect(200); // over: archivable while published
    expect((await http().get('/api/gallery/albums/archived-event-album').expect(200)).body.event).toBeNull();
  });

  it('a cancelled event is listed with the past ones, whatever its date', async () => {
    const e = await make({ slug: 'cancelled-later' });
    expect(await slugs('upcoming')).toContain('cancelled-later');
    await admin.post(`/api/admin/events/${e.id}/status`).send({ status: 'cancelled' }).expect(200);
    expect(await slugs('upcoming')).not.toContain('cancelled-later');
    expect(await slugs('ongoing')).not.toContain('cancelled-later');
    expect(await slugs('past')).toContain('cancelled-later');
    expect((await http().get('/api/events/cancelled-later').expect(200)).body.registration.state).toBe('cancelled');
  });
});
