import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp } from './helpers';

let app: INestApplication;
let prisma: PrismaService;
let admin: ReturnType<typeof request.agent>;
const T = 'آزمون محتوا';
const later = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
});
afterAll(async () => {
  await prisma.post.deleteMany({ where: { titleFa: { startsWith: T } } });
  await prisma.eventSponsor.deleteMany({ where: { sponsor: { nameFa: { startsWith: T } } } });
  await prisma.event.deleteMany({ where: { titleFa: { startsWith: T } } });
  await prisma.sponsor.deleteMany({ where: { nameFa: { startsWith: T } } });
  await prisma.teamMember.deleteMany({ where: { fullNameFa: { startsWith: T } } });
  await prisma.publicationIssue.deleteMany({ where: { titleFa: { startsWith: T } } });
  await prisma.publication.deleteMany({ where: { nameFa: { startsWith: T } } });
  const el = (await prisma.election.findMany({ where: { titleFa: { startsWith: T } }, select: { id: true } })).map((e) => e.id);
  await prisma.electionCandidate.deleteMany({ where: { electionId: { in: el } } });
  await prisma.election.deleteMany({ where: { id: { in: el } } });
  await app.close();
});

describe('admin content (panel part 4)', () => {
  it('posts: publishing a scheduled post without a time publishes it now; a future time needs «scheduled»', async () => {
    const p = (
      await admin
        .post('/api/admin/posts')
        .send({ postType: 'news', titleFa: `${T} خبر`, bodyFa: '<p>متن</p>', status: 'scheduled', publishedAt: later(48) })
        .expect(201)
    ).body;
    expect(p.status).toBe('scheduled');
    await admin
      .patch(`/api/admin/posts/${p.id}`)
      .send({ status: 'published', publishedAt: later(5) })
      .expect(400);
    const q = (await admin.patch(`/api/admin/posts/${p.id}`).send({ status: 'published', publishedAt: null }).expect(200)).body;
    expect(q.status).toBe('published');
    expect(new Date(q.publishedAt).getTime()).toBeLessThanOrEqual(Date.now());
    await request(app.getHttpServer())
      .get(`/api/posts/${encodeURIComponent(q.slug)}`)
      .expect(200);
  });

  it('?lang=en lists only news and events with an English title; the English body is cleaned like the Persian one', async () => {
    const pub = { postType: 'news', bodyFa: '<p>متن</p>', status: 'published' };
    const withEn = (
      await admin
        .post('/api/admin/posts')
        .send({ ...pub, titleFa: `${T} انگلیسی‌دار`, titleEn: 'With English', bodyEn: '<p>Body</p><script>alert(1)</script>' })
        .expect(201)
    ).body;
    const faOnly = (
      await admin
        .post('/api/admin/posts')
        .send({ ...pub, titleFa: `${T} فقط فارسی` })
        .expect(201)
    ).body;
    const http = () => request(app.getHttpServer());
    const ids = (b: { items: { id: string }[] }) => b.items.map((x) => x.id);
    const en = (await http().get('/api/posts?type=news&lang=en&pageSize=100').expect(200)).body;
    expect(ids(en)).toContain(withEn.id);
    expect(ids(en)).not.toContain(faOnly.id);
    expect(ids((await http().get('/api/posts?type=news&pageSize=100').expect(200)).body)).toEqual(expect.arrayContaining([withEn.id, faOnly.id]));
    const detail = (
      await http()
        .get(`/api/posts/${encodeURIComponent(withEn.slug)}`)
        .expect(200)
    ).body;
    expect(detail.bodyEn).toContain('<p>Body</p>');
    expect(detail.bodyEn).not.toContain('script');
    await http().get('/api/posts?lang=fr').expect(400);

    const me = BigInt((await admin.get('/api/auth/me')).body.id);
    const ev = (titleFa: string, titleEn: string | null) =>
      prisma.event.create({
        data: {
          slug: `content-en-${titleFa.length}-${Date.now()}`,
          titleFa,
          titleEn,
          eventType: 'workshop',
          status: 'published',
          startsAt: later(24),
          endsAt: later(26),
          createdBy: me,
        },
      });
    const e1 = await ev(`${T} رویداد انگلیسی‌دار`, 'English event');
    const e2 = await ev(`${T} رویداد فارسی`, '');
    const evs = (await http().get('/api/events?when=all&lang=en&pageSize=100').expect(200)).body;
    expect(ids(evs)).toContain(e1.id.toString());
    expect(ids(evs)).not.toContain(e2.id.toString());
  });

  it('team, sponsors: new rows go last in their group; a sponsor used by an event is not deleted; edits are audited', async () => {
    const secretary = (await prisma.teamGroup.findUniqueOrThrow({ where: { slug: 'secretary' } })).id.toString();
    const last = await prisma.teamMember.aggregate({ where: { groupId: BigInt(secretary) }, _max: { sortOrder: true } });
    const m = (
      await admin
        .post('/api/admin/team')
        .send({ fullNameFa: `${T} عضو`, groupId: secretary, positionFa: 'دبیر' })
        .expect(201)
    ).body;
    expect(m.sortOrder).toBe((last._max?.sortOrder ?? -1) + 1);
    await admin
      .patch(`/api/admin/team/${m.id}`)
      .send({ fullNameFa: `${T} عضو`, groupId: secretary, positionFa: 'دبیر ۲' })
      .expect(200);
    expect(await prisma.auditLog.count({ where: { action: 'team.update', entityId: BigInt(m.id) } })).toBe(1);

    const s = (
      await admin
        .post('/api/admin/sponsors')
        .send({ nameFa: `${T} حامی` })
        .expect(201)
    ).body;
    const ev = await prisma.event.create({
      data: {
        slug: `content-test-${Date.now()}`,
        titleFa: `${T} رویداد`,
        eventType: 'workshop',
        startsAt: new Date(),
        endsAt: new Date(),
        createdBy: BigInt((await admin.get('/api/auth/me')).body.id),
      },
    });
    await prisma.eventSponsor.create({ data: { eventId: ev.id, sponsorId: BigInt(s.id) } });
    const list = (await admin.get('/api/admin/sponsors').expect(200)).body as { id: string; _count: { eventSponsors: number } }[];
    expect(list.find((x) => x.id === s.id)?._count.eventSponsors).toBe(1);
    expect((await admin.delete(`/api/admin/sponsors/${s.id}`).expect(409)).body.code).toBe('sponsor_in_use');
  });

  it('publications: a taken issue number is refused by name; a publication with issues is not deleted', async () => {
    const pub = (
      await admin
        .post('/api/admin/publications')
        .send({ pubType: 'magazine', nameFa: `${T} نشریه`, externalLinks: { telegram: 'https://t.me/x' } })
        .expect(201)
    ).body;
    expect(pub.externalLinks).toEqual({ telegram: 'https://t.me/x' });
    const issue = { publicationId: pub.id, issueNumber: 3, titleFa: `${T} شماره`, pdfUrl: 'http://localhost/files/a.pdf' };
    const i = (await admin.post('/api/admin/issues').send(issue).expect(201)).body;
    expect(
      (
        await admin
          .post('/api/admin/issues')
          .send({ ...issue, titleFa: `${T} دوم` })
          .expect(409)
      ).body.code,
    ).toBe('number_taken');
    await admin
      .patch(`/api/admin/issues/${i.id}`)
      .send({ ...issue, status: 'published' })
      .expect(200);
    expect((await admin.delete(`/api/admin/publications/${pub.id}`).expect(400)).body.code).toBe('publication_in_use');
    const upd = (
      await admin
        .patch(`/api/admin/publications/${pub.id}`)
        .send({ pubType: 'magazine', nameFa: `${T} نشریه ۲` })
        .expect(200)
    ).body;
    expect(upd.externalLinks).toEqual({ telegram: 'https://t.me/x' });
  });

  it('elections: one for the panel, minute edits keep stored seconds, close early, only drafts are deleted', async () => {
    const body = { titleFa: `${T} انتخابات`, seats: 1, maxChoices: 1, votingStartsAt: later(24), votingEndsAt: later(48) };
    const e = (await admin.post('/api/admin/elections').send(body).expect(201)).body;
    const one = (await admin.get(`/api/admin/elections/${e.id}`).expect(200)).body;
    expect(one).toMatchObject({ phase: 'draft', voters: 0, candidates: {} });
    await admin.post(`/api/admin/elections/${e.id}/close`).expect(400);
    await admin.post(`/api/admin/elections/${e.id}/open`).expect(200);
    await admin.delete(`/api/admin/elections/${e.id}`).expect(400);
    // voting is running, its start stored with seconds
    const start = new Date(Date.now() - 3_600_000 + 17_123);
    await prisma.election.update({ where: { id: BigInt(e.id) }, data: { votingStartsAt: start } });
    const toMinute = (d: Date) => new Date(Math.floor(+d / 60_000) * 60_000).toISOString();
    await admin
      .put(`/api/admin/elections/${e.id}`)
      .send({ ...body, votingStartsAt: toMinute(start), descriptionFa: 'متن تازه' })
      .expect(200);
    expect(+(await prisma.election.findUniqueOrThrow({ where: { id: BigInt(e.id) } })).votingStartsAt).toBe(+start);
    await admin
      .put(`/api/admin/elections/${e.id}`)
      .send({ ...body, votingStartsAt: toMinute(start), seats: 2, maxChoices: 2 })
      .expect(400);
    await admin
      .put(`/api/admin/elections/${e.id}`)
      .send({ ...body, votingStartsAt: toMinute(start), votingEndsAt: later(-0.1) })
      .expect(400);
    await admin.post(`/api/admin/elections/${e.id}/close`).expect(200);
    const closed = (await admin.get(`/api/admin/elections/${e.id}`).expect(200)).body;
    expect(closed.phase).toBe('closed');
    // texts can still be fixed after the end
    await admin
      .put(`/api/admin/elections/${e.id}`)
      .send({ ...body, votingStartsAt: toMinute(start), votingEndsAt: closed.votingEndsAt, descriptionFa: 'اصلاح' })
      .expect(200);

    const d = (
      await admin
        .post('/api/admin/elections')
        .send({ ...body, titleFa: `${T} پیش‌نویس` })
        .expect(201)
    ).body;
    await admin.post(`/api/admin/elections/${d.id}/candidates`).send({ fullNameFa: 'نامزد دستی' }).expect(201);
    await admin.delete(`/api/admin/elections/${d.id}`).expect(200);
    expect(await prisma.election.count({ where: { id: BigInt(d.id) } })).toBe(0);
  });
});
