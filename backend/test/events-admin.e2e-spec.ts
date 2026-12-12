import { type INestApplication } from '@nestjs/common';
import type request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp } from './helpers';

let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, organizer: Agent, member: Agent;
const meId = async (a: Agent) => (await a.get('/api/auth/me')).body.id as string;
const day = (d: number, h: number) => new Date(Date.now() + d * 86_400_000 + h * 3_600_000).toISOString();
let eventId = '';

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  organizer = await login(app, '09160000201', { email: 'org@test.local' });
  member = await login(app, '09160000202', { firstNameFa: 'سارا', lastNameFa: 'نیکو', email: 'sn@test.local' });
  await admin
    .post(`/api/admin/users/${await meId(organizer)}/roles`)
    .send({ roleKey: 'event_organizer' })
    .expect(201);
  organizer = await login(app, '09160000201'); // a fresh session carries the new role
  const e = await admin
    .post('/api/admin/events')
    .send({
      eventType: 'workshop',
      titleFa: 'کارگاه آزمون پنل',
      price: '0',
      sessions: [
        { startsAt: day(3, 0), endsAt: day(3, 2) },
        { startsAt: day(10, 0), endsAt: day(10, 2) },
      ],
    })
    .expect(201);
  eventId = e.body.id;
  await admin.post(`/api/admin/events/${eventId}/status`).send({ status: 'published' }).expect(200);
});
afterAll(async () => {
  const ids = (await Promise.all([organizer, member].map(meId))).map(BigInt);
  const events = (await prisma.event.findMany({ where: { titleFa: { startsWith: 'کارگاه آزمون پنل' } }, select: { id: true } })).map((e) => e.id);
  await prisma.sessionAttendance.deleteMany({ where: { session: { eventId: { in: events } } } });
  await prisma.eventRegistration.deleteMany({ where: { eventId: { in: events } } });
  await prisma.eventSession.deleteMany({ where: { eventId: { in: events } } });
  await prisma.eventStaff.deleteMany({ where: { eventId: { in: events } } });
  await prisma.event.deleteMany({ where: { id: { in: events } } });
  await prisma.userRole.deleteMany({ where: { userId: { in: ids } } });
  await app.close();
});

describe('admin events (panel endpoints)', () => {
  it('stores session times exactly as sent, whatever the database server time zone is', async () => {
    const e = (await admin.get(`/api/admin/events/${eventId}`).expect(200)).body;
    const sent = day(3, 0);
    await admin
      .put(`/api/admin/events/${eventId}`)
      .send({
        eventType: 'workshop',
        titleFa: e.titleFa,
        price: '0',
        sessions: [
          { id: e.eventSessions[0].id, startsAt: sent, endsAt: day(3, 2) },
          { id: e.eventSessions[1].id, startsAt: e.eventSessions[1].startsAt, endsAt: e.eventSessions[1].endsAt },
        ],
      })
      .expect(200);
    // epoch seconds don't depend on any session time zone
    const [row] = await prisma.$queryRawUnsafe<{ e: number }[]>(`select extract(epoch from starts_at)::float8 as e from event_sessions where id = ${e.eventSessions[0].id}`);
    expect(Math.abs(row.e * 1000 - new Date(sent).getTime())).toBeLessThan(1000);
    const back = (await admin.get(`/api/admin/events/${eventId}`).expect(200)).body;
    expect(Math.abs(new Date(back.eventSessions[0].startsAt).getTime() - new Date(sent).getTime())).toBeLessThan(1000);
    expect(back.registrations).toEqual({});
  });

  it('attendance: a grid row per confirmed registrant, marked and unmarked by hand', async () => {
    const uid = BigInt(await meId(member));
    const reg = await prisma.eventRegistration.create({ data: { eventId: BigInt(eventId), userId: uid, status: 'confirmed', checkinCode: 'TESTPANEL1' } });
    const a = (await admin.get(`/api/admin/events/${eventId}/attendance`).expect(200)).body;
    expect(a.confirmed).toBe(1);
    expect(a.people[0]).toMatchObject({ registrationId: reg.id.toString(), sessionIds: [], eligible: false, user: { firstNameFa: 'سارا' } });
    const sid = a.sessions[0].id;
    await admin.put(`/api/admin/events/${eventId}/attendance`).send({ registrationId: reg.id.toString(), sessionId: sid, present: true }).expect(200);
    await admin.put(`/api/admin/events/${eventId}/attendance`).send({ registrationId: reg.id.toString(), sessionId: sid, present: true }).expect(200); // twice is fine
    let b = (await admin.get(`/api/admin/events/${eventId}/attendance`).expect(200)).body;
    expect(b.people[0].sessionIds).toEqual([sid]);
    expect(b.sessions[0].present).toBe(1);
    expect(b.people[0].percent).toBe(50);
    await admin.put(`/api/admin/events/${eventId}/attendance`).send({ registrationId: reg.id.toString(), sessionId: sid, present: false }).expect(200);
    b = (await admin.get(`/api/admin/events/${eventId}/attendance`).expect(200)).body;
    expect(b.people[0].sessionIds).toEqual([]);
    // a session of another event is refused
    const other = await prisma.eventSession.findFirst({ where: { eventId: { not: BigInt(eventId) } } });
    if (other) await admin.put(`/api/admin/events/${eventId}/attendance`).send({ registrationId: reg.id.toString(), sessionId: other.id.toString(), present: true }).expect(400);
    expect(await prisma.auditLog.count({ where: { action: { in: ['attendance.mark', 'attendance.unmark'] }, entityId: reg.id } })).toBe(3);
    const ev = (await admin.get(`/api/admin/events/${eventId}`).expect(200)).body;
    expect(ev.registrations).toEqual({ confirmed: 1 });
  });

  it('find-user takes an exact mobile only, and only for people who manage the event', async () => {
    const u = (await admin.get(`/api/admin/events/${eventId}/find-user?phone=${encodeURIComponent('۰۹۱۶۰۰۰۰۲۰۲')}`).expect(200)).body;
    expect(u).toMatchObject({ firstNameFa: 'سارا', phone: '09160000202' });
    expect(u).not.toHaveProperty('email');
    await admin.get(`/api/admin/events/${eventId}/find-user?phone=09169999999`).expect(404);
    await admin.get(`/api/admin/events/${eventId}/find-user?phone=12345678901`).expect(400);
    await organizer.get(`/api/admin/events/${eventId}/find-user?phone=09160000202`).expect(403);
    await member.get(`/api/admin/events/${eventId}/find-user?phone=09160000202`).expect(403);
  });

  it('an organizer (events.manage_own) can pick speakers and sees only their own events', async () => {
    await organizer.get('/api/admin/speakers?active=true').expect(200);
    const mine = await organizer
      .post('/api/admin/events')
      .send({ eventType: 'webinar', titleFa: 'کارگاه آزمون پنل — سازمان‌دهنده', price: '0', sessions: [{ startsAt: day(5, 0), endsAt: day(5, 1) }] })
      .expect(201);
    const list = (await organizer.get('/api/admin/events').expect(200)).body;
    expect(list.items.map((e: { id: string }) => e.id)).toEqual([mine.body.id]);
    await organizer.get(`/api/admin/events/${eventId}/attendance`).expect(403);
    await organizer.get(`/api/admin/events/${mine.body.id}/find-user?phone=09160000202`).expect(200);
  });

  it('scores list and discount targets', async () => {
    const s = (await admin.get(`/api/admin/events/${eventId}/scores`).expect(200)).body;
    expect(s).toEqual({ scores: [], rows: [] });
    const t = (await admin.get('/api/admin/discounts/targets').expect(200)).body;
    expect(t.events.some((e: { id: string }) => e.id === eventId)).toBe(true);
    expect(Array.isArray(t.courses)).toBe(true);
    await organizer.get('/api/admin/discounts/targets').expect(403);
  });
});
