import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { mailOutbox } from '../src/notify/mail.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp } from './helpers';

let app: INestApplication;
let prisma: PrismaService;
let admin: ReturnType<typeof request.agent>;
const T = 'آزمون پنل۵';
const STAFF = '09140005501';

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
});
afterAll(async () => {
  await prisma.contactMessageReply.deleteMany({ where: { message: { fullName: { startsWith: T } } } });
  await prisma.contactMessage.deleteMany({ where: { fullName: { startsWith: T } } });
  await prisma.certificate.deleteMany({ where: { recipientNameFa: { startsWith: T } } });
  await prisma.eventRegistration.deleteMany({ where: { event: { titleFa: { startsWith: T } } } });
  await prisma.event.deleteMany({ where: { titleFa: { startsWith: T } } });
  await prisma.user.deleteMany({ where: { firstNameFa: T } });
  await prisma.usefulLink.deleteMany({ where: { titleFa: { startsWith: T } } });
  await prisma.city.deleteMany({ where: { nameFa: { startsWith: T } } });
  await prisma.province.deleteMany({ where: { nameFa: { startsWith: T } } });
  await prisma.siteSetting.deleteMany({ where: { settingKey: 'contact.notify_email' } });
  // with TEST_DB_HARDEN=1 the app role may not delete security logs (by design): leaving them is harmless
  await prisma.securityEvent.deleteMany({ where: { target: '09140005599' } }).catch(() => undefined);
  await app.close();
});

describe('admin panel part 5', () => {
  it('inbox: staff list, a referred staff member sees only their messages, an email reply is mailed', async () => {
    const send = (fullName: string, email?: string) =>
      request(app.getHttpServer())
        .post('/api/contact')
        .send({ messageType: 'contact', fullName, email, phone: email ? undefined : '09121110000', message: 'سلام، یک پیام آزمایشی.' })
        .expect(201);
    const a = (await send(`${T} یک`, 'one@example.com')).body.id as string;
    const b = (await send(`${T} دو`)).body.id as string;
    const staff = await login(app, STAFF);
    const me = (await staff.get('/api/auth/me')).body.id as string;
    // a role that doesn't manage messages: only what is referred to them
    const role = await prisma.role.findFirstOrThrow({ where: { roleKey: { not: 'super_admin' }, rolePermissions: { none: { permission: { permKey: 'messages.manage' } } } } });
    await admin.post(`/api/admin/users/${me}/roles`).send({ roleKey: role.roleKey }).expect(201);
    const list = (await admin.get('/api/admin/messages/staff').expect(200)).body as { id: string; roles: string[] }[];
    expect(list.find((s) => s.id === me)?.roles).toContain(role.nameFa);
    await admin.patch(`/api/admin/messages/${a}`).send({ assignedTo: me }).expect(200);
    const again = await login(app, STAFF); // a fresh session carries the new role
    const mine = (await again.get('/api/admin/messages').expect(200)).body.items as { id: string }[];
    expect(mine.map((m) => m.id)).toContain(a);
    expect(mine.map((m) => m.id)).not.toContain(b);
    expect(await prisma.contactMessage.count({ where: { id: { in: mine.map((m) => BigInt(m.id)) }, NOT: { assignedTo: BigInt(me) } } })).toBe(0);
    await again.get(`/api/admin/messages/${b}`).expect(404);
    await again.get('/api/admin/messages/staff').expect(403);
    await admin.post(`/api/admin/messages/${b}/replies`).send({ kind: 'reply', body: 'پاسخ' }).expect(400);
    const before = mailOutbox.length;
    await admin.post(`/api/admin/messages/${a}/replies`).send({ kind: 'reply', body: 'پاسخ آزمایشی شاخه' }).expect(201);
    expect(mailOutbox.slice(before).some((m) => m.to === 'one@example.com' && m.text.includes('پاسخ آزمایشی شاخه'))).toBe(true);
    expect((await prisma.contactMessage.findUniqueOrThrow({ where: { id: BigInt(a) } })).status).toBe('in_progress');
  });

  it('certificates: one by hand (confirmed only, never twice), filters and stats', async () => {
    const meId = BigInt((await admin.get('/api/auth/me')).body.id);
    const ev = await prisma.event.create({
      data: {
        slug: `panel5-${Date.now()}`,
        titleFa: `${T} رویداد`,
        eventType: 'workshop',
        startsAt: new Date(),
        endsAt: new Date(),
        hasCertificate: true,
        status: 'published',
        createdBy: meId,
      },
    });
    const n = String(Date.now()).slice(-7);
    const u = await prisma.user.create({ data: { phone: `0914${n}`, email: `p5-${n}@example.com`, firstNameFa: T, lastNameFa: 'دارنده' } });
    const reg = await prisma.eventRegistration.create({ data: { eventId: ev.id, userId: u.id, status: 'pending_payment', holdExpiresAt: new Date(Date.now() + 600_000) } });
    expect((await admin.post(`/api/admin/events/${ev.id}/certificates/one`).send({ registrationId: reg.id.toString() }).expect(400)).body.code).toBe('registration_not_confirmed');
    await prisma.eventRegistration.update({ where: { id: reg.id }, data: { status: 'confirmed', holdExpiresAt: null, checkinCode: `P5-${n}` } });
    const before = (await admin.get('/api/admin/certificates/stats').expect(200)).body;
    const c = (await admin.post(`/api/admin/events/${ev.id}/certificates/one`).send({ registrationId: reg.id.toString() }).expect(201)).body;
    expect(c.code).toBe(before.nextCode);
    expect((await admin.post(`/api/admin/events/${ev.id}/certificates/one`).send({ registrationId: reg.id.toString() }).expect(409)).body.code).toBe('certificate_exists');
    const after = (await admin.get('/api/admin/certificates/stats').expect(200)).body;
    expect(after.attendance).toBe(before.attendance + 1);
    const byEvent = (await admin.get(`/api/admin/certificates?eventId=${ev.id}&type=attendance&status=valid`).expect(200)).body;
    expect(byEvent.items.map((x: { code: string }) => x.code)).toEqual([c.code]);
    expect(byEvent.items[0].event.titleFa).toBe(ev.titleFa);
    await admin.post(`/api/admin/certificates/${c.id}/revoke`).send({ reason: 'آزمون ابطال' }).expect(200);
    expect((await admin.get(`/api/admin/certificates?eventId=${ev.id}&status=valid`).expect(200)).body.total).toBe(0);
    expect((await admin.get(`/api/admin/certificates?eventId=${ev.id}&status=revoked`).expect(200)).body.total).toBe(1);
  });

  it('settings: a private key is never public; links keep their order', async () => {
    await admin
      .put('/api/admin/settings')
      .send({ items: [{ key: 'contact.notify_email', valueFa: 'inbox@example.com' }] })
      .expect(200);
    const pub = (await request(app.getHttpServer()).get('/api/settings').expect(200)).body;
    expect(pub['contact.notify_email']).toBeUndefined();
    const all = (await admin.get('/api/admin/settings').expect(200)).body;
    expect(all['contact.notify_email'].fa).toBe('inbox@example.com');
    const x = (
      await admin
        .post('/api/admin/useful-links')
        .send({ titleFa: `${T} الف`, url: 'https://a.example.com', linkGroup: 'other' })
        .expect(201)
    ).body;
    const y = (
      await admin
        .post('/api/admin/useful-links')
        .send({ titleFa: `${T} ب`, url: 'https://b.example.com', linkGroup: 'other' })
        .expect(201)
    ).body;
    expect(y.sortOrder).toBe(x.sortOrder + 1);
    await admin
      .put('/api/admin/useful-links/order')
      .send({ ids: [y.id, x.id] })
      .expect(200);
    const links = (await request(app.getHttpServer()).get('/api/useful-links').expect(200)).body.filter((l: { titleFa: string }) => l.titleFa.startsWith(T));
    expect(links.map((l: { id: string }) => l.id)).toEqual([y.id, x.id]);
  });

  it('reference: a province with cities is not deleted; audit facets and date range', async () => {
    const p = (
      await admin
        .post('/api/admin/reference/provinces')
        .send({ nameFa: `${T} استان`, sortOrder: 99 })
        .expect(201)
    ).body;
    const c = (
      await admin
        .post('/api/admin/reference/cities')
        .send({ nameFa: `${T} شهر`, provinceId: p.id })
        .expect(201)
    ).body;
    expect((await admin.delete(`/api/admin/reference/provinces/${p.id}`).expect(400)).body.code).toBe('in_use');
    await admin.delete(`/api/admin/reference/cities/${c.id}`).expect(200);
    await admin.delete(`/api/admin/reference/provinces/${p.id}`).expect(200);
    const f = (await admin.get('/api/admin/audit-logs/facets').expect(200)).body;
    expect(f.actors.length).toBeGreaterThan(0);
    expect(f.entityTypes.some((t: { entityType: string }) => t.entityType === 'provinces')).toBe(true);
    const old = (await admin.get('/api/admin/audit-logs?from=2000-01-01&to=2000-01-02').expect(200)).body;
    expect(old.total).toBe(0);
    const recent = (await admin.get(`/api/admin/audit-logs?action=reference.&from=${new Date(Date.now() - 60_000).toISOString()}`).expect(200)).body;
    expect(recent.items.map((r: { action: string }) => r.action)).toEqual(expect.arrayContaining(['reference.create', 'reference.delete']));
  });

  it('security: events are paged; an unlock is written to the audit log', async () => {
    const page = (await admin.get('/api/admin/security/events?pageSize=5').expect(200)).body;
    expect(page).toMatchObject({ page: 1, pageSize: 5 });
    expect(typeof page.pages).toBe('number');
    await admin.post('/api/admin/security/unlock').send({ target: '09140005599' }).expect(200);
    expect(await prisma.auditLog.count({ where: { action: 'security.unlock', createdAt: { gt: new Date(Date.now() - 60_000) } } })).toBeGreaterThan(0);
  });
});
