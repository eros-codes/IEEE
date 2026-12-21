import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp } from './helpers';

/**
 * Who may vote is set per election by an admin (members only, faculties, majors, entry years), checked against the
 * education fixed when the membership was approved; and elections can be switched off for the whole site.
 */
let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, ece: Agent, civil: Agent, guest: Agent;
const http = () => request(app.getHttpServer());
const meId = async (a: Agent) => BigInt((await a.get('/api/auth/me')).body.id as string);
const at = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const ids: Record<string, bigint> = {};
let id: string;
const slug = 'council-ece-only';

/** A Tabriz student with an approved membership (education fixed at approval). */
async function member(a: Agent, facultyId: bigint, majorId: bigint, entryYear: number) {
  const userId = await meId(a);
  await prisma.userEducation.create({ data: { userId, studentStatus: 'tabriz', facultyId, majorId, degreeLevel: 'bachelor', studentId: `40${entryYear}${userId}`, entryYear } });
  const m = await prisma.membership.create({ data: { userId, status: 'pending', termsAcceptedAt: new Date() } });
  await admin.post(`/api/admin/memberships/${m.id}/approve`).send({}).expect(201);
}

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  ece = await login(app, '09170000031', { email: 'er-ece@test.local' });
  civil = await login(app, '09170000032', { email: 'er-civil@test.local' });
  guest = await login(app, '09170000033', { email: 'er-guest@test.local' });
  ids.ece = (await prisma.faculty.findFirstOrThrow({ where: { nameFa: 'دانشکده مهندسی برق و کامپیوتر' } })).id;
  ids.ee = (await prisma.major.findFirstOrThrow({ where: { nameFa: 'مهندسی برق' } })).id;
  const civilFm = await prisma.facultyMajor.findFirstOrThrow({ where: { major: { nameFa: 'مهندسی عمران' } } });
  ids.civilFaculty = civilFm.facultyId;
  ids.civil = civilFm.majorId;
  await member(ece, ids.ece, ids.ee, 1403);
  await member(civil, ids.civilFaculty, ids.civil, 1403);
});
afterAll(async () => {
  await prisma.siteSetting.deleteMany({ where: { settingKey: 'elections.enabled' } });
  await app.close();
});

describe('who may vote', () => {
  it('an admin sets faculties and entry years; they are checked and shown on the page', async () => {
    await admin
      .post('/api/admin/elections')
      .send({ slug, titleFa: 'انتخابات شورای انجمن', seats: 5, maxChoices: 5, votingStartsAt: at(-1), votingEndsAt: at(5), voterEntryYearMin: 1404, voterEntryYearMax: 1400 })
      .expect(400);
    const e = await admin
      .post('/api/admin/elections')
      .send({
        slug,
        titleFa: 'انتخابات شورای انجمن',
        seats: 5,
        maxChoices: 5,
        votingStartsAt: at(-1),
        votingEndsAt: at(5),
        voterFacultyIds: [ids.ece.toString()],
        voterEntryYearMin: 1400,
      })
      .expect(201);
    id = e.body.id;
    await admin.post(`/api/admin/elections/${id}/candidates`).send({ fullNameFa: 'نامزد یک' }).expect(201);
    await admin.post(`/api/admin/elections/${id}/open`).expect(200);
    const page = (await ece.get(`/api/elections/${slug}`).expect(200)).body;
    expect(page.voters).toMatchObject({ membersOnly: true, faculties: [{ nameFa: 'دانشکده مهندسی برق و کامپیوتر' }], entryYearMin: 1400 });
    expect(page.voterFacultyIds).toBeUndefined();
    expect(page.me).toMatchObject({ eligible: true, canVote: true });
    expect((await civil.get(`/api/elections/${slug}`)).body.me).toMatchObject({ eligible: false, canVote: false });
    expect((await admin.get(`/api/admin/elections/${id}`)).body).toMatchObject({ eligible: 1, siteEnabled: true });
  });

  it('editing one year is checked against the other one stored', async () => {
    const base = { slug: 'council-years', titleFa: 'انتخابات آزمایشی سال‌ها', seats: 3, maxChoices: 3, votingStartsAt: at(48), votingEndsAt: at(72) };
    const e = (
      await admin
        .post('/api/admin/elections')
        .send({ ...base, voterEntryYearMin: 1402 })
        .expect(201)
    ).body;
    expect(
      (
        await admin
          .put(`/api/admin/elections/${e.id}`)
          .send({ ...base, voterEntryYearMax: 1400 })
          .expect(400)
      ).body.code,
    ).toBe('voter_years');
    await admin
      .put(`/api/admin/elections/${e.id}`)
      .send({ ...base, voterEntryYearMax: 1404 })
      .expect(200);
    expect((await admin.get(`/api/admin/elections/${e.id}`)).body).toMatchObject({ voterEntryYearMin: 1402, voterEntryYearMax: 1404 });
    await admin.delete(`/api/admin/elections/${e.id}`).expect(200);
  });

  it('only the eligible vote', async () => {
    const cand = (await http().get(`/api/elections/${slug}`)).body.candidates[0].id;
    expect(
      (
        await civil
          .post(`/api/elections/${slug}/vote`)
          .send({ candidateIds: [cand] })
          .expect(403)
      ).body.code,
    ).toBe('not_eligible');
    await guest
      .post(`/api/elections/${slug}/vote`)
      .send({ candidateIds: [cand] })
      .expect(403);
    await ece
      .post(`/api/elections/${slug}/vote`)
      .send({ candidateIds: [cand] })
      .expect(200);
  });

  it('the rules are frozen once voting has begun', async () => {
    const cur = (await admin.get(`/api/admin/elections/${id}`)).body;
    const body = { titleFa: cur.titleFa, seats: 5, maxChoices: 5, votingStartsAt: cur.votingStartsAt, votingEndsAt: cur.votingEndsAt, voterFacultyIds: [] };
    expect((await admin.put(`/api/admin/elections/${id}`).send(body).expect(400)).body.code).toBe('election_frozen');
    // the main form leaves the voter rules out: its text edits still go through and the rules stay
    const { voterFacultyIds: _f, ...texts } = body;
    await admin
      .put(`/api/admin/elections/${id}`)
      .send({ ...texts, descriptionFa: 'متن تازه' })
      .expect(200);
    const after = (await admin.get(`/api/admin/elections/${id}`)).body;
    expect(after).toMatchObject({ descriptionFa: 'متن تازه', voterFacultyIds: [ids.ece.toString()], voterEntryYearMin: 1400 });
  });

  it("a member can't move into an eligible faculty: education is fixed at approval, an admin can correct it", async () => {
    const body = { studentStatus: 'tabriz', facultyId: ids.ece.toString(), majorId: ids.ee.toString(), degreeLevel: 'bachelor', studentId: '4031234', entryYear: 1403 };
    expect((await civil.put('/api/me/education').send(body).expect(400)).body.code).toBe('education_locked');
    const civilId = await meId(civil);
    await admin.put(`/api/admin/users/${civilId}/education`).send(body).expect(200);
    expect((await civil.get(`/api/elections/${slug}`)).body.me.eligible).toBe(true);
  });
});

describe('switched off for the site', () => {
  it('no trace in the public API or the sitemap; the panel still works', async () => {
    await civil.put('/api/admin/elections/site').send({ enabled: false }).expect(403);
    await admin.put('/api/admin/elections/site').send({ enabled: false }).expect(200);
    expect((await admin.get('/api/admin/elections/site')).body).toEqual({ enabled: false });
    await http().get('/api/elections').expect(404);
    await http().get(`/api/elections/${slug}`).expect(404);
    await civil
      .post(`/api/elections/${slug}/vote`)
      .send({ candidateIds: ['1'] })
      .expect(404);
    expect(JSON.stringify((await http().get('/api/sitemap')).body)).not.toContain(slug);
    expect((await admin.get(`/api/admin/elections/${id}`).expect(200)).body.siteEnabled).toBe(false);
    // nor a link into them: the council heading's «انتخابات», a banner about them, a banner's second button there
    const groups = (await admin.get('/api/admin/team-groups').expect(200)).body as { id: string; slug: string }[];
    const council = groups.find((g) => g.slug === 'council')!.id;
    await admin.post('/api/admin/team').send({ fullNameFa: 'عضو شورای آزمون', groupId: council, positionFa: 'عضو' }).expect(201);
    const about = (
      await admin
        .post('/api/admin/banners')
        .send({ kind: 'live', titleFa: 'رأی‌گیری باز است', buttonLabelFa: 'رأی دهید', linkUrl: `/elections/${slug}`, priority: 0 })
        .expect(201)
    ).body.id as string;
    const other = (
      await admin
        .post('/api/admin/banners')
        .send({ kind: 'live', titleFa: 'کارگاه تازه', buttonLabelFa: 'ثبت‌نام', linkUrl: '/events', secondaryLabelFa: 'انتخابات', secondaryUrl: '/elections', priority: 1 })
        .expect(201)
    ).body.id as string;
    const councilLink = async () => ((await http().get('/api/team').expect(200)).body as { slug: string; linkUrl: string | null }[]).find((g) => g.slug === 'council')!;
    expect(await councilLink()).toMatchObject({ linkUrl: null, linkLabelFa: null, linkLabelEn: null });
    const shown = (await http().get('/api/banners/current').expect(200)).body;
    expect(shown).toMatchObject({ id: other, linkUrl: '/events', secondaryUrl: null, secondaryLabelFa: null });
    // the general settings page can set it too
    await admin
      .put('/api/admin/settings')
      .send({ items: [{ key: 'elections.enabled', valueFa: 'true' }] })
      .expect(200);
    await http().get(`/api/elections/${slug}`).expect(200);
    expect(await councilLink()).toMatchObject({ linkUrl: '/elections', linkLabelFa: 'انتخابات' });
    expect((await http().get('/api/banners/current').expect(200)).body.id).toBe(about);
    for (const b of [about, other]) await admin.delete(`/api/admin/banners/${b}`).expect(200);
  });
});
