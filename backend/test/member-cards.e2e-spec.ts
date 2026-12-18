import { type INestApplication } from '@nestjs/common';
import sharp from 'sharp';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp } from './helpers';

/**
 * Printed membership cards: the card settings (domain, validity), the member's photo and its review, issuing (one
 * active card each; a new one revokes the old), the print files, and the QR's check page (signed links only).
 */
let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, m: Agent, other: Agent;
const http = () => request(app.getHttpServer());
const meId = async (x: Agent) => BigInt((await x.get('/api/auth/me')).body.id as string);
let mid: bigint;
const nextYear = () => new Date(Date.now() + 300 * 86_400_000).toISOString().slice(0, 10);
const jpeg = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: '#cfd8dc' } })
    .jpeg()
    .toBuffer();
const binary = (res: request.Response, cb: (e: Error | null, b: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  m = await login(app, '09190000071', { firstNameFa: 'ترانه', lastNameFa: 'کارتی', email: 'card-m@test.local' });
  other = await login(app, '09190000072', { firstNameFa: 'پویا', email: 'card-o@test.local' });
  const userId = await meId(m);
  const fm = await prisma.facultyMajor.findFirstOrThrow();
  await prisma.userEducation.create({
    data: { userId, studentStatus: 'tabriz', facultyId: fm.facultyId, majorId: fm.majorId, degreeLevel: 'bachelor', studentId: '4031234567', verifiedAt: new Date() },
  });
  mid = (await prisma.membership.create({ data: { userId, status: 'approved', termsAcceptedAt: new Date(), reviewedAt: new Date() } })).id;
});
afterAll(() => app.close());

describe('membership cards', () => {
  it('the settings: nothing can be issued until the domain and the validity date are set', async () => {
    const s = (await admin.get('/api/admin/cards/settings').expect(200)).body;
    expect(s).toMatchObject({ domain: null, validUntil: null, canIssue: false, active: 0 });
    expect(s.problems).toHaveLength(2);
    await m.put('/api/admin/cards/settings').send({ domain: 'ieee.example.ir', validUntil: nextYear() }).expect(403);
    await admin.put('/api/admin/cards/settings').send({ domain: 'not a domain', validUntil: nextYear() }).expect(400);
    await admin.put('/api/admin/cards/settings').send({ domain: 'ieee.example.ir', validUntil: '2020-01-01' }).expect(400);
  });

  it('the photo: a member sends it, an admin rejects it with a reason or approves it', async () => {
    await other
      .post('/api/me/membership/card-photo')
      .attach('file', await jpeg(600, 800), 'me.jpg')
      .expect(400); // not a member
    await m
      .post('/api/me/membership/card-photo')
      .attach('file', await jpeg(200, 200), 'me.jpg')
      .expect(400); // too small
    await m.post('/api/me/membership/card-photo').attach('file', Buffer.from('not an image'), 'me.jpg').expect(400);
    const r = (
      await m
        .post('/api/me/membership/card-photo')
        .attach('file', await jpeg(900, 1200), 'me.jpg')
        .expect(201)
    ).body;
    expect(r).toMatchObject({ photo: { status: 'pending', note: null }, card: null });
    // kept privately, normalized
    const own = await m.get('/api/me/membership/card-photo').buffer(true).parse(binary).expect(200);
    expect(await sharp(own.body as Buffer).metadata()).toMatchObject({ format: 'jpeg', width: 680, height: 920 });
    await other.get(`/api/admin/memberships/${mid}/card-photo`).expect(403);
    await admin.get(`/api/admin/memberships/${mid}/card-photo`).expect(200);
    expect((await admin.get('/api/admin/cards?view=photos').expect(200)).body.items).toHaveLength(1);

    await admin.put(`/api/admin/memberships/${mid}/card-photo`).send({ approve: false }).expect(400); // a reason
    await admin.put(`/api/admin/memberships/${mid}/card-photo`).send({ approve: false, note: 'پس‌زمینه باید سفید باشد' }).expect(200);
    expect((await m.get('/api/me/membership/card').expect(200)).body.photo).toMatchObject({ status: 'rejected', note: 'پس‌زمینه باید سفید باشد' });
    await m
      .post('/api/me/membership/card-photo')
      .attach('file', await jpeg(900, 1200), 'me.jpg')
      .expect(201);
    await admin.put(`/api/admin/memberships/${mid}/card-photo`).send({ approve: true }).expect(200);
    expect((await m.get('/api/me/membership/card').expect(200)).body.photo.status).toBe('approved');
  });

  it('issuing waits for the settings; then a serial, what was printed, the print files', async () => {
    // a preview works before the settings (marked SAMPLE)
    const pv = await admin.get(`/api/admin/memberships/${mid}/card-preview/front`).buffer(true).parse(binary).expect(200);
    expect(await sharp(pv.body as Buffer).metadata()).toMatchObject({ format: 'png', width: 1012, height: 627 });
    await admin.post(`/api/admin/memberships/${mid}/cards`).expect(409); // no settings yet
    const s = (await admin.put('/api/admin/cards/settings').send({ domain: 'https://IEEE.Example.ir/', validUntil: nextYear() }).expect(200)).body;
    expect(s).toMatchObject({ domain: 'ieee.example.ir', canIssue: true, problems: [] });

    await m.post(`/api/admin/memberships/${mid}/cards`).expect(403);
    const c = (await admin.post(`/api/admin/memberships/${mid}/cards`).expect(201)).body;
    expect(c).toMatchObject({ kind: 'blue', tier: 'blue', status: 'active', domain: 'ieee.example.ir', nameFa: 'ترانه کارتی', studentId: '4031234567' });
    expect(c.serial).toMatch(/^BU-\d{5}$/);
    for (const side of ['front', 'back']) {
      const img = await admin.get(`/api/admin/cards/${c.id}/${side}`).buffer(true).parse(binary).expect(200);
      expect(await sharp(img.body as Buffer).metadata()).toMatchObject({ format: 'png', width: 1012, height: 627 });
    }
    await m.get(`/api/admin/cards/${c.id}/front`).expect(403);
    // the member's own copy
    await m.get('/api/me/membership/card/front').expect(200);
    expect((await m.get('/api/me/membership/card').expect(200)).body.card).toMatchObject({ serial: c.serial, kind: 'blue', expired: false });
    expect((await admin.get('/api/admin/cards?view=queue').expect(200)).body.counts).toMatchObject({ queue: 0, issued: 1, photos: 0 });
  });

  it('the QR: only a signed link opens it; staff see a little more', async () => {
    const card = await prisma.membershipCard.findFirstOrThrow({ where: { membershipId: mid, status: 'active' } });
    const svc = app.get((await import('../src/memberships/cards.service')).CardsService);
    const sig = svc.signature(card.serial);
    expect(svc.url(card.domain, card.serial)).toBe(`https://ieee.example.ir/c/${card.serial}/${sig}`);
    await http().get(`/api/cards/${card.serial}/AAAAAAAAAA`).expect(404);
    await http()
      .get(`/api/cards/BU-00001/${svc.signature('BU-00001')}`)
      .expect(404); // signed, but no such card
    const pub = (await http().get(`/api/cards/${card.serial}/${sig}`).expect(200)).body;
    expect(pub).toMatchObject({ status: 'active', valid: true, nameFa: 'ترانه کارتی', tier: 'blue', membership: 'active', staff: null });
    expect(JSON.stringify(pub)).not.toContain('4031234567'); // no student id for the public
    const staff = (await admin.get(`/api/cards/${card.serial}/${sig}`).expect(200)).body;
    expect(staff.staff).toMatchObject({ membershipId: mid.toString(), studentId: '4031234567' });
    await admin.get(`/api/admin/cards/by-serial/${card.serial}/photo`).expect(200);
    await other.get(`/api/admin/cards/by-serial/${card.serial}/photo`).expect(403);
  });

  it('a tier change shows the card is out of date; a new card revokes the old one', async () => {
    await admin.put(`/api/admin/memberships/${mid}/tier`).send({ tier: 'gold', reason: 'عضو شورا' }).expect(200);
    const issued = (await admin.get('/api/admin/cards?view=issued').expect(200)).body.items;
    expect(issued[0].stale).toMatchObject({ expired: false, kind: 'gold', domain: null });
    const old = await prisma.membershipCard.findFirstOrThrow({ where: { membershipId: mid, status: 'active' } });
    const fresh = (await admin.post(`/api/admin/memberships/${mid}/cards`).expect(201)).body;
    expect(fresh.serial).toMatch(/^GD-\d{5}$/);
    expect(await prisma.membershipCard.findUniqueOrThrow({ where: { id: old.id } })).toMatchObject({ status: 'revoked', revokeReason: 'صدور کارت جدید' });
    const svc = app.get((await import('../src/memberships/cards.service')).CardsService);
    expect(
      (
        await http()
          .get(`/api/cards/${old.serial}/${svc.signature(old.serial)}`)
          .expect(200)
      ).body,
    ).toMatchObject({ status: 'revoked', valid: false });
    await admin.get(`/api/admin/cards/${old.id}/front`).expect(409); // not printed again
    // a domain change: the active card names the old one
    await admin.put('/api/admin/cards/settings').send({ domain: 'ieee.tabriz.ir', validUntil: nextYear() }).expect(200);
    expect((await admin.get('/api/admin/cards/settings').expect(200)).body).toMatchObject({ active: 1, otherDomain: 1 });
    expect((await admin.get('/api/admin/cards?view=issued').expect(200)).body.items[0].stale.domain).toBe('ieee.example.ir');
  });

  it('printing several at once: one ZIP with both sides', async () => {
    const c = await prisma.membershipCard.findFirstOrThrow({ where: { membershipId: mid, status: 'active' } });
    const z = await admin
      .post('/api/admin/cards/print')
      .send({ ids: [c.id.toString()] })
      .buffer(true)
      .parse(binary)
      .expect(200);
    const b = z.body as Buffer;
    expect(b.subarray(0, 2).toString()).toBe('PK');
    expect(b.toString('latin1')).toContain(`${c.serial}-front.png`);
    expect(b.toString('latin1')).toContain(`${c.serial}-back.png`);
  });

  it('revoking a card takes its chip back', async () => {
    await admin.put(`/api/admin/memberships/${mid}/card`).send({ uid: '04A1B2C3D4' }).expect(200);
    const c = await prisma.membershipCard.findFirstOrThrow({ where: { membershipId: mid, status: 'active' } });
    await admin.post(`/api/admin/cards/${c.id}/revoke`).send({}).expect(400); // a reason
    await admin.post(`/api/admin/cards/${c.id}/revoke`).send({ reason: 'کارت گم شده' }).expect(200);
    await admin.post(`/api/admin/cards/${c.id}/revoke`).send({ reason: 'دوباره' }).expect(409);
    expect(await prisma.membership.findUniqueOrThrow({ where: { id: mid } })).toMatchObject({ cardUid: null });
    expect((await m.get('/api/me/membership/card').expect(200)).body.card).toBeNull();
    expect((await admin.get('/api/admin/cards?view=queue').expect(200)).body.counts.queue).toBe(1);
  });
});
