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

describe('deleting a user at their request (anonymise)', () => {
  it('removes what identifies them, keeps payments and certificates, signs them out, and only an admin may', async () => {
    const gone = await login(app, '09160000199', { firstNameFa: 'پویا', lastNameFa: 'رحمانی', email: 'gone@test.local' });
    const id = BigInt(await meId(gone));
    await gone.patch('/api/me/profile').send({ nationalCode: '0098765434', birthDate: '2002-02-02' }).expect(200);
    const city = await prisma.city.findFirstOrThrow({ select: { id: true, provinceId: true } });
    await prisma.userResidence.create({ data: { userId: id, provinceId: city.provinceId, cityId: city.id, address: 'تبریز، خیابان امام', postalCode: '5166616471' } });
    await prisma.contactMessage.create({ data: { messageType: 'contact', userId: id, fullName: 'پویا رحمانی', phone: '09160000199', message: 'سلام، یه سؤال دارم' } });
    const pay = await prisma.payment.create({ data: { userId: id, amount: 500_000n, purpose: 'event', gateway: 'mock', status: 'paid', refId: 'ANON1', paidAt: new Date() } });
    const ms = await prisma.membership.create({ data: { userId: id, status: 'approved', termsAcceptedAt: new Date(), ieeeMemberNumber: '12345' } });

    await member.post(`/api/admin/users/${id}/anonymize`).expect(403);
    await admin.post(`/api/admin/users/${await meId(admin)}/anonymize`).expect(400); // not yourself
    await admin.post(`/api/admin/users/${id}/anonymize`).expect(200);
    await admin.post(`/api/admin/users/${id}/anonymize`).expect(409);

    const u = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(u).toMatchObject({
      phone: `del-${id}`,
      email: `deleted-${id}@deleted.invalid`,
      firstNameFa: 'کاربر',
      lastNameFa: 'حذف‌شده',
      nationalCodeEnc: null,
      nationalCodeHash: null,
      birthDate: null,
      isActive: false,
    });
    expect(await prisma.userResidence.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.authSession.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.otpCode.count({ where: { target: '09160000199' } })).toBe(0);
    expect(await prisma.contactMessage.findFirstOrThrow({ where: { userId: id } })).toMatchObject({ fullName: 'کاربر حذف‌شده', phone: null, message: '—' });
    expect(await prisma.membership.findUniqueOrThrow({ where: { id: ms.id } })).toMatchObject({ status: 'cancelled', ieeeMemberNumber: null });
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: pay.id } })).toMatchObject({ userId: id, status: 'paid' });
    await gone.get('/api/auth/me').expect(401);
    // the phone number is free again: signing up with it makes a new, empty account
    const again = await login(app, '09160000199', { email: 'again@test.local' });
    expect(BigInt(await meId(again))).not.toBe(id);

    await prisma.payment.delete({ where: { id: pay.id } });
    await prisma.membership.delete({ where: { id: ms.id } });
  });
});

describe('security records are kept for six months', () => {
  it('the daily purge removes older sign-in sessions, codes, events and playbacks, and the IP of older audit entries', async () => {
    const { RetentionService } = await import('../src/audit/retention.service');
    const u = BigInt(await meId(member));
    const old = new Date(Date.now() - 200 * 86_400_000);
    const fresh = new Date(Date.now() - 10 * 86_400_000);
    const s1 = await prisma.authSession.create({ data: { userId: u, refreshTokenHash: `old-${Date.now()}`, ip: '1.2.3.4', expiresAt: old, createdAt: old } });
    const s2 = await prisma.authSession.create({ data: { userId: u, refreshTokenHash: `new-${Date.now()}`, ip: '1.2.3.5', expiresAt: new Date(Date.now() + 86_400_000) } });
    const e1 = await prisma.securityEvent.create({ data: { eventType: 'test_old', ip: '1.2.3.4', createdAt: old } });
    const e2 = await prisma.securityEvent.create({ data: { eventType: 'test_retention_new', ip: '1.2.3.4', createdAt: fresh } });
    const a1 = await prisma.auditLog.create({ data: { action: 'test.old', entityType: 'test', ip: '1.2.3.4', createdAt: old } });
    await app.get(RetentionService).purge();
    expect(await prisma.authSession.findUnique({ where: { id: s1.id } })).toBeNull();
    expect(await prisma.authSession.findUnique({ where: { id: s2.id } })).not.toBeNull();
    expect(await prisma.securityEvent.findUnique({ where: { id: e1.id } })).toBeNull();
    expect(await prisma.securityEvent.findUnique({ where: { id: e2.id } })).not.toBeNull();
    expect(await prisma.auditLog.findUniqueOrThrow({ where: { id: a1.id } })).toMatchObject({ action: 'test.old', ip: null });
    await prisma.authSession.delete({ where: { id: s2.id } });
  });
});
