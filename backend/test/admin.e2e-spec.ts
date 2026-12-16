import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp } from './helpers';

let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, editor: Agent, teacher: Agent, member: Agent;
const meId = async (a: Agent) => (await a.get('/api/auth/me')).body.id as string;

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  editor = await login(app, '09160000101', { email: 'ed@test.local' });
  teacher = await login(app, '09160000102', { email: 'tch@test.local' });
  member = await login(app, '09160000103', { firstNameFa: 'نگار', lastNameFa: 'عباسی', email: 'm@test.local' });
  await admin
    .post(`/api/admin/users/${await meId(editor)}/roles`)
    .send({ roleKey: 'content_editor' })
    .expect(201);
  await admin
    .post(`/api/admin/users/${await meId(teacher)}/roles`)
    .send({ roleKey: 'instructor' })
    .expect(201);
});
// other suites share the database and count memberships and roles: leave nothing behind
afterAll(async () => {
  const ids = await Promise.all([editor, teacher, member].map(meId));
  await prisma.membership.deleteMany({ where: { userId: { in: ids.map(BigInt) } } });
  await prisma.userRole.deleteMany({ where: { userId: { in: ids.map(BigInt) } } });
  await app.close();
});

describe('admin dashboard', () => {
  it('opens only for admin permissions (instructor-only and plain users are refused)', async () => {
    await member.get('/api/admin/dashboard').expect(403);
    await teacher.get('/api/admin/dashboard').expect(403);
    await teacher.get('/api/admin/badges').expect(403);
    await request(app.getHttpServer()).get('/api/admin/dashboard').expect(401);
  });

  it('shows each block only to roles that cover it', async () => {
    const full = (await admin.get('/api/admin/dashboard').expect(200)).body;
    expect(full.members).toMatchObject({ approved: expect.any(Number), pending: expect.any(Number) });
    expect(full.registrations).toMatchObject({ last30: expect.any(Number), previous30: expect.any(Number) });
    expect(full.income).toEqual({ events: expect.any(String), courses: expect.any(String) });
    expect(Array.isArray(full.chart)).toBe(true);
    expect(Array.isArray(full.recent)).toBe(true);

    const ed = (await editor.get('/api/admin/dashboard').expect(200)).body;
    expect(ed).toMatchObject({ members: null, registrations: null, income: null, upcoming: null, chart: null, recent: null, unreadMessages: null });
  });

  it('counts a pending membership in the queue and the badge', async () => {
    // the profile isn't complete in this test, so make the request directly
    const uid = BigInt(await meId(member));
    await prisma.membership.upsert({ where: { userId: uid }, create: { userId: uid, status: 'pending', termsAcceptedAt: new Date() }, update: { status: 'pending' } });
    const d = (await admin.get('/api/admin/dashboard').expect(200)).body;
    expect(d.members.pending).toBeGreaterThanOrEqual(1);
    expect(d.members.queue.some((m: { user: { firstNameFa: string } }) => m.user.firstNameFa === 'نگار')).toBe(true);
    const b = (await admin.get('/api/admin/badges').expect(200)).body;
    expect(b.memberships).toBe(d.members.pending);
    expect((await editor.get('/api/admin/badges').expect(200)).body).toEqual({ memberships: 0, messages: 0, courses: 0, refunds: 0, articles: 0 });
  });
});

describe('admin users', () => {
  it('staff=true lists only people with a role', async () => {
    const r = (await admin.get('/api/admin/users?staff=true&pageSize=100').expect(200)).body;
    const ids = r.items.map((u: { id: string }) => u.id);
    expect(ids).toContain(await meId(editor));
    expect(ids).not.toContain(await meId(member));
    for (const u of r.items) expect(u.userRoles.length).toBeGreaterThan(0);
  });

  it('a national code that no longer decrypts shows as empty instead of failing the profile', async () => {
    const uid = BigInt(await meId(member));
    await prisma.user.update({ where: { id: uid }, data: { nationalCodeEnc: 'v1:AAAAAAAAAAAAAAAA:AAAA:AAAAAAAAAAAAAAAAAAAAAA', nationalCodeHash: 'f'.repeat(64) } });
    const r = (await admin.get(`/api/admin/users/${uid}`).expect(200)).body;
    expect(r.user.nationalCode).toBeNull();
    await prisma.user.update({ where: { id: uid }, data: { nationalCodeEnc: null, nationalCodeHash: null } });
  });
});
