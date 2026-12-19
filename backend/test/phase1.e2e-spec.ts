import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import sharp from 'sharp';
import { TokensService } from '../src/auth/tokens.service';
import { PiiService } from '../src/common/pii.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RbacService } from '../src/rbac/rbac.service';
import { lastMailCode, lastOtp, smsTo, login, makeApp, wait } from './helpers';

const ADMIN = '09140000000';
// PNG magic bytes and header, but pixel data that doesn't decode
const BROKEN_PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

let app: INestApplication;
let prisma: PrismaService;
let admin: ReturnType<typeof request.agent>;

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, ADMIN);
});
afterAll(() => app.close());

const http = () => request(app.getHttpServer());

describe('health & public', () => {
  it('health', () => http().get('/api/health').expect(200));
  it('reference lists', async () => {
    const p = await http().get('/api/reference/provinces').expect(200);
    expect(p.body[0].nameFa).toBe('آذربایجان شرقی');
    expect(typeof p.body[0].id).toBe('string'); // bigint → string
    const c = await http().get(`/api/reference/provinces/${p.body[0].id}/cities`).expect(200);
    expect(c.body.map((x: { nameFa: string }) => x.nameFa)).toContain('تبریز');
  });
  it('settings are public, editing is not', async () => {
    const s = await http().get('/api/settings').expect(200);
    expect(s.body['certificate.code_prefix'].en).toBe('TBZ_');
    await http().put('/api/admin/settings').send({ items: [] }).expect(401);
  });
  it('unknown body fields are rejected', async () => {
    const r = await http().post('/api/auth/otp/request').send({ phone: '09121111111', isAdmin: true }).expect(400);
    expect(r.body.code).toBe('validation_failed');
  });
});

describe('OTP login & signup', () => {
  const phone = '09121111111';
  it('accepts Persian digits and +98 format', async () => {
    await http().post('/api/auth/otp/request').send({ phone: '+98۹۱۲۱۱۱۱۱۱۱' }).expect(200);
    expect(lastOtp(phone)).toMatch(/^\d{5}$/);
  });
  it('resend too soon → 429 with retryAfter', async () => {
    const r = await http().post('/api/auth/otp/request').send({ phone }).expect(429);
    expect(r.body.code).toBe('otp_wait');
  });
  it('wrong code counts attempts, then locks', async () => {
    await wait(1100);
    await http().post('/api/auth/otp/request').send({ phone }).expect(200);
    const good = lastOtp(phone);
    const bad = good === '00000' ? '11111' : '00000';
    const r1 = await http().post('/api/auth/otp/verify').send({ phone, code: bad }).expect(400);
    expect(r1.body.details.attemptsLeft).toBe(4);
    for (let i = 0; i < 4; i++) await http().post('/api/auth/otp/verify').send({ phone, code: bad });
    const r2 = await http().post('/api/auth/otp/verify').send({ phone, code: good }).expect(429);
    expect(r2.body.code).toBe('otp_locked');
  });
  it('new phone → signupToken → register → logged in', async () => {
    await wait(1100);
    const agent = request.agent(app.getHttpServer());
    await agent.post('/api/auth/otp/request').send({ phone }).expect(200);
    const v = await agent
      .post('/api/auth/otp/verify')
      .send({ phone, code: lastOtp(phone) })
      .expect(200);
    expect(v.body.isNew).toBe(true);
    // code is single-use
    await agent
      .post('/api/auth/otp/verify')
      .send({ phone, code: lastOtp(phone) })
      .expect(400);
    await agent.post('/api/auth/register').send({ signupToken: v.body.signupToken, firstNameFa: 'Ali', lastNameFa: 'رضایی', email: 'a@b.ir' }).expect(400); // latin fa name
    const r = await agent.post('/api/auth/register').send({ signupToken: v.body.signupToken, firstNameFa: 'علی', lastNameFa: 'رضایی', email: 'Ali@Test.Local' }).expect(201);
    expect(r.body.user.email).toBe('ali@test.local');
    expect(r.body.user).not.toHaveProperty('passwordHash');
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.phone).toBe(phone);
    expect(me.body.roles).toEqual([]);
    // the signup token can't create a second account
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ signupToken: v.body.signupToken, firstNameFa: 'علی', lastNameFa: 'رضایی', email: 'x@test.local' })
      .expect(409);
  });
  it('existing phone logs straight in', async () => {
    await wait(1100);
    const agent = request.agent(app.getHttpServer());
    await agent.post('/api/auth/otp/request').send({ phone }).expect(200);
    const v = await agent
      .post('/api/auth/otp/verify')
      .send({ phone, code: lastOtp(phone) })
      .expect(200);
    expect(v.body.isNew).toBe(false);
    await agent.get('/api/auth/me').expect(200);
  });
  it('email taken → 409', async () => {
    const p = '09122222222';
    const agent = request.agent(app.getHttpServer());
    await agent.post('/api/auth/otp/request').send({ phone: p }).expect(200);
    const v = await agent
      .post('/api/auth/otp/verify')
      .send({ phone: p, code: lastOtp(p) })
      .expect(200);
    const r = await agent.post('/api/auth/register').send({ signupToken: v.body.signupToken, firstNameFa: 'سارا', lastNameFa: 'احمدی', email: 'ali@test.local' }).expect(409);
    expect(r.body.code).toBe('email_taken');
  });
});

describe('sessions, refresh, logout', () => {
  it('refresh rotates; old refresh token stops working; logout kills the session', async () => {
    const agent = await login(app, '09123333333');
    const before = await prisma.authSession.findFirstOrThrow({ where: { user: { phone: '09123333333' } }, orderBy: { id: 'desc' } });
    await agent.post('/api/auth/refresh').expect(200);
    const after = await prisma.authSession.findUniqueOrThrow({ where: { id: before.id } });
    expect(after.refreshTokenHash).not.toBe(before.refreshTokenHash);
    // replaying a cookie set from before rotation fails — simulate by sending a garbage token
    await http().post('/api/auth/refresh').set('Cookie', 'refresh_token=nope').expect(401);
    const sessions = await agent.get('/api/auth/sessions').expect(200);
    expect(sessions.body.some((s: { current: boolean }) => s.current)).toBe(true);
    await agent.post('/api/auth/logout').expect(200);
    await agent.get('/api/auth/me').expect(401);
  });
  it('bearer token works and dies with the session', async () => {
    const agent = await login(app, '09124444444');
    const me = await agent.get('/api/auth/me').expect(200);
    const s = await prisma.authSession.findFirstOrThrow({ where: { userId: BigInt(me.body.id) } });
    const tokens = app.get(TokensService);
    const bearer = tokens.signAccess(BigInt(me.body.id), s.id);
    await http().get('/api/auth/me').set('Authorization', `Bearer ${bearer}`).expect(200);
    await prisma.authSession.update({ where: { id: s.id }, data: { revokedAt: new Date() } });
    await http().get('/api/auth/me').set('Authorization', `Bearer ${bearer}`).expect(401);
  });
});

describe('password', () => {
  it('set, login, wrong password, reset by SMS', async () => {
    const phone = '09125555555';
    const agent = await login(app, phone, { email: 'pw@test.local' });
    await agent.post('/api/auth/password').send({ newPassword: 'short' }).expect(400);
    await agent.post('/api/auth/password').send({ newPassword: 'goodpass123' }).expect(200);
    await agent.post('/api/auth/password').send({ newPassword: 'another123' }).expect(400); // current required now
    await http().post('/api/auth/login').send({ login: 'PW@test.local', password: 'goodpass123' }).expect(200);
    await http().post('/api/auth/login').send({ login: phone, password: 'goodpass123' }).expect(200);
    const bad = await http().post('/api/auth/login').send({ login: phone, password: 'wrong123' }).expect(401);
    expect(bad.body.code).toBe('bad_credentials');
    await http().post('/api/auth/login').send({ login: '09129999999', password: 'goodpass123' }).expect(401);
    // reset
    await http().post('/api/auth/password/reset/request').send({ phone }).expect(200);
    await http()
      .post('/api/auth/password/reset')
      .send({ phone, code: lastOtp(phone), newPassword: 'resetpass9' })
      .expect(200);
    await agent.get('/api/auth/me').expect(401); // reset signs out everywhere
    await http().post('/api/auth/login').send({ login: phone, password: 'resetpass9' }).expect(200);
  });
  it('reset request for unknown phone looks the same and sends nothing', async () => {
    const r = await http().post('/api/auth/password/reset/request').send({ phone: '09120000001' }).expect(200);
    expect(await smsTo(app, '09120000001')).toBe('');
    expect(r.body).toHaveProperty('expiresIn');
  });
});

describe('email & phone change', () => {
  it('verifies email by code', async () => {
    const agent = await login(app, '09126666666', { email: 'old@test.local' });
    await agent.post('/api/auth/email/request').send({ email: 'ali@test.local' }).expect(409);
    await agent.post('/api/auth/email/request').send({ email: 'new@test.local' }).expect(200);
    const r = await agent
      .post('/api/auth/email/confirm')
      .send({ email: 'new@test.local', code: lastMailCode('new@test.local') })
      .expect(200);
    expect(r.body.user.email).toBe('new@test.local');
    expect(r.body.user.emailVerifiedAt).toBeTruthy();
  });
  it('changes phone by code', async () => {
    const agent = await login(app, '09127777777');
    await agent.post('/api/auth/phone/request').send({ phone: '09121111111' }).expect(409);
    await agent.post('/api/auth/phone/request').send({ phone: '09127777778' }).expect(200);
    const r = await agent
      .post('/api/auth/phone/confirm')
      .send({ phone: '09127777778', code: lastOtp('09127777778') })
      .expect(200);
    expect(r.body.user.phone).toBe('09127777778');
  });
});

describe('profile, education, residence', () => {
  let agent: ReturnType<typeof request.agent>;
  let ids: Record<string, string>;
  beforeAll(async () => {
    agent = await login(app, '09130000001', { email: 'stu@test.local' });
    const fac = await prisma.faculty.findFirstOrThrow({ where: { nameFa: 'دانشکده مهندسی برق و کامپیوتر' } });
    const ee = await prisma.major.findFirstOrThrow({ where: { nameFa: 'مهندسی برق' } });
    const civil = await prisma.major.findFirstOrThrow({ where: { nameFa: 'مهندسی عمران' } });
    const spec = await prisma.specialization.findFirstOrThrow({ where: { majorId: ee.id, nameFa: 'الکترونیک' } });
    const compSpec = await prisma.specialization.findFirstOrThrow({ where: { nameFa: 'نرم‌افزار' } });
    const prov = await prisma.province.findFirstOrThrow({ where: { nameFa: 'آذربایجان شرقی' } });
    const tabriz = await prisma.city.findFirstOrThrow({ where: { nameFa: 'تبریز' } });
    const tehran = await prisma.city.findFirstOrThrow({ where: { nameFa: 'تهران' } });
    const dorm = await prisma.dormitory.findFirstOrThrow();
    ids = Object.fromEntries(
      Object.entries({ fac: fac.id, ee: ee.id, civil: civil.id, spec: spec.id, compSpec: compSpec.id, prov: prov.id, tabriz: tabriz.id, tehran: tehran.id, dorm: dorm.id }).map(
        ([k, v]) => [k, v.toString()],
      ),
    );
  });

  it('national code checksum + uniqueness', async () => {
    await agent.patch('/api/me/profile').send({ nationalCode: '1234567890' }).expect(400);
    const r = await agent.patch('/api/me/profile').send({ nationalCode: '۰۰۱۲۳۴۵۶۷۹', firstNameEn: 'Ali', birthDate: '2004-05-01' }).expect(200);
    expect(r.body.user.nationalCode).toBe('0012345679');
    // stored encrypted: no plain digits in the row, a fresh IV each write, and the hash is stable
    const row = await prisma.user.findUniqueOrThrow({ where: { phone: '09130000001' } });
    expect(row.nationalCodeEnc).toMatch(/^v1:/);
    expect(row.nationalCodeEnc).not.toContain('0012345679');
    const raw = await prisma.$queryRaw<{ t: string }[]>`SELECT row_to_json(u)::text AS t FROM users u WHERE phone = '09130000001'`;
    expect(raw[0].t).not.toContain('0012345679');
    await agent.patch('/api/me/profile').send({ nationalCode: '0012345679' }).expect(200);
    const row2 = await prisma.user.findUniqueOrThrow({ where: { phone: '09130000001' } });
    expect(row2.nationalCodeEnc).not.toBe(row.nationalCodeEnc);
    expect(row2.nationalCodeHash).toBe(row.nationalCodeHash);
    // a tampered ciphertext is rejected, not silently decrypted
    const pii = app.get(PiiService);
    const [v, iv, ct, tag] = row.nationalCodeEnc!.split(':');
    expect(() => pii.decrypt('national_code', [v, iv, ct.replace(/^./, (c: string) => (c === 'A' ? 'B' : 'A')), tag].join(':'))).toThrow();
    expect(() => pii.decrypt('foreign_id', row.nationalCodeEnc)).toThrow(); // bound to its column
    const other = await login(app, '09130000002');
    const dup = await other.patch('/api/me/profile').send({ nationalCode: '0012345679' }).expect(409);
    expect(dup.body.code).toBe('id_taken');
    // switching to a foreign id clears the national code
    const f = await other.patch('/api/me/profile').send({ foreignId: 'p1234567' }).expect(200);
    expect(f.body.user.foreignId).toBe('P1234567');
    const both = await other.patch('/api/me/profile').send({ nationalCode: '0012345679', foreignId: 'X12345' }).expect(400);
    expect(both.body.code).toBe('one_id_only');
  });

  it('residence needs education first', async () => {
    const r = await agent
      .put('/api/me/residence')
      .send({ provinceId: ids.prov, cityId: ids.tabriz, residency: 'native', address: 'تبریز، خیابان امام، کوچه ۱۲', postalCode: '5166616471' })
      .expect(400);
    expect(r.body.code).toBe('education_first');
  });

  it('tabriz student: major must belong to faculty, spec to major', async () => {
    await agent.put('/api/me/education').send({ studentStatus: 'tabriz', facultyId: ids.fac, majorId: ids.civil, degreeLevel: 'bachelor' }).expect(400);
    await agent
      .put('/api/me/education')
      .send({ studentStatus: 'tabriz', facultyId: ids.fac, majorId: ids.ee, specializationId: ids.compSpec, degreeLevel: 'master', studentId: '40312345' })
      .expect(400);
    await agent.put('/api/me/education').send({ studentStatus: 'tabriz', facultyId: ids.fac, majorId: ids.ee }).expect(400); // degree missing
    await agent.put('/api/me/education').send({ studentStatus: 'tabriz', facultyId: ids.fac, majorId: ids.ee, degreeLevel: 'bachelor' }).expect(400); // student id missing
    const r = await agent
      .put('/api/me/education')
      .send({
        studentStatus: 'tabriz',
        facultyId: ids.fac,
        majorId: ids.ee,
        specializationId: ids.spec,
        degreeLevel: 'bachelor',
        studentId: '۴۰۳۱۲۳۴۵',
        entryYear: 1403,
        universityName: 'ignored',
      })
      .expect(200);
    expect(r.body.education.universityName).toBeNull();
    expect(r.body.education.studentId).toBe('40312345');
    expect(r.body.education.major.nameFa).toBe('مهندسی برق');
    // a bachelor's has no specialization (one sent anyway is dropped); from a master's on it's kept
    expect(r.body.education.specializationId).toBeNull();
    const master = await agent
      .put('/api/me/education')
      .send({ studentStatus: 'tabriz', facultyId: ids.fac, majorId: ids.ee, specializationId: ids.spec, degreeLevel: 'master', studentId: '40312345', entryYear: 1403 })
      .expect(200);
    expect(master.body.education.specializationId).toBe(ids.spec);
  });

  it('city must be in province; native needs postal code; non-native needs dorm', async () => {
    await agent
      .put('/api/me/residence')
      .send({ provinceId: ids.prov, cityId: ids.tehran, residency: 'native', address: 'تهران، خیابان آزادی', postalCode: '5166616471' })
      .expect(400);
    await agent.put('/api/me/residence').send({ provinceId: ids.prov, cityId: ids.tabriz, residency: 'native', address: 'تبریز، خیابان امام' }).expect(400);
    await agent.put('/api/me/residence').send({ provinceId: ids.prov, cityId: ids.tabriz, residency: 'non_native' }).expect(400);
    await agent.put('/api/me/residence').send({ provinceId: ids.prov, cityId: ids.tabriz, residency: 'non_native', dormitoryId: ids.dorm }).expect(400); // po box or postal code
    const r = await agent
      .put('/api/me/residence')
      .send({ provinceId: ids.prov, cityId: ids.tabriz, residency: 'non_native', dormitoryId: ids.dorm, poBox: '123', address: 'should be cleared' })
      .expect(200);
    expect(r.body.residence.address).toBeNull();
    expect(r.body.residence.dormitory.id).toBe(ids.dorm);
    expect(r.body.user.profileCompletedAt).toBeTruthy();
  });

  it('switching to not_student drops the student residence (sign-up stays complete: it needs only the education)', async () => {
    const r = await agent.put('/api/me/education').send({ studentStatus: 'not_student', lastDegree: 'bachelor', majorId: ids.ee }).expect(200);
    expect(r.body.education.majorId).toBeNull();
    expect(r.body.residence).toBeNull();
    expect(r.body.user.profileCompletedAt).toBeTruthy();
    await agent
      .put('/api/me/residence')
      .send({ provinceId: ids.prov, cityId: ids.tabriz, residency: 'native', address: 'تبریز، خیابان امام، کوچه ۱۲', postalCode: '5166616471' })
      .expect(200);
    const back = await agent
      .put('/api/me/education')
      .send({ studentStatus: 'tabriz', facultyId: ids.fac, majorId: ids.ee, degreeLevel: 'bachelor', studentId: '40312345' })
      .expect(200);
    expect(back.body.residence).toBeNull();
    await agent
      .put('/api/me/residence')
      .send({ provinceId: ids.prov, cityId: ids.tabriz, residency: 'native', address: 'تبریز، خیابان امام، کوچه ۱۲', postalCode: '5166616471' })
      .expect(200);
  });

  it('avatar: real PNG accepted, fake or broken rejected, old file replaced', async () => {
    await agent.post('/api/me/avatar').attach('file', Buffer.from('not an image'), { filename: 'x.png', contentType: 'image/png' }).expect(400);
    // a file that only looks like a PNG is refused instead of being published as it is
    const broken = await agent.post('/api/me/avatar').attach('file', BROKEN_PNG, { filename: 'x.png', contentType: 'image/png' }).expect(400);
    expect(broken.body.code).toBe('bad_image');
    const png = await sharp({ create: { width: 64, height: 64, channels: 4, background: '#08c' } })
      .png()
      .toBuffer();
    const a = await agent.post('/api/me/avatar').attach('file', png, { filename: 'a.png', contentType: 'image/png' }).expect(201);
    expect(a.body.avatarUrl).toMatch(/\/files\/avatars\/\d{4}\/\d{2}\/.+\.webp$/);
    const path = new URL(a.body.avatarUrl).pathname;
    await http().get(path).expect(200);
    await agent.post('/api/me/avatar').attach('file', png, { filename: 'b.png', contentType: 'image/png' }).expect(201);
    await http().get(path).expect(404);
  });

  it('avatar: a phone photo is re-encoded, so its GPS position is never published', async () => {
    // a 1200×800 JPEG with a GPS position in its EXIF, like a photo taken with a phone
    const photo = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#3a6' } })
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '38/1 4/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '46/1 17/1 0/1' } })
      .toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();
    const r = await agent.post('/api/me/avatar').attach('file', photo, { filename: 'me.jpg', contentType: 'image/jpeg' }).expect(201);
    const served = await http()
      .get(new URL(r.body.avatarUrl).pathname)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(served.status).toBe(200);
    const meta = await sharp(served.body as Buffer).metadata();
    expect(meta.format).toBe('webp');
    expect([meta.width, meta.height]).toEqual([512, 512]);
    expect(meta.exif).toBeUndefined();
  });

  describe('membership', () => {
    it('incomplete profile cannot apply', async () => {
      const other = await login(app, '09130000003');
      const r = await other.post('/api/me/membership').send({ acceptTerms: true }).expect(400);
      expect(r.body.code).toBe('profile_incomplete');
    });
    it('sign-up needs only the education; membership also needs the identity number, birth date and residence', async () => {
      const other = await login(app, '09130000004');
      const edu = await other
        .put('/api/me/education')
        .send({ studentStatus: 'tabriz', facultyId: ids.fac, majorId: ids.ee, degreeLevel: 'bachelor', studentId: '40312346', entryYear: 1403 })
        .expect(200);
      expect(edu.body.user.profileCompletedAt).toBeTruthy();
      let r = await other.post('/api/me/membership').send({ acceptTerms: true }).expect(400);
      expect(r.body).toMatchObject({ code: 'membership_info_missing', details: { missing: ['identity', 'birthDate', 'residence'] } });
      await other.patch('/api/me/profile').send({ nationalCode: '0098765434', birthDate: '2004-05-01' }).expect(200);
      r = await other.post('/api/me/membership').send({ acceptTerms: true }).expect(400);
      expect(r.body.details).toEqual({ missing: ['residence'] });
      await other.put('/api/me/residence').send({ provinceId: ids.prov, cityId: ids.tabriz, residency: 'non_native', dormitoryId: ids.dorm, poBox: '124' }).expect(200);
      await other.post('/api/me/membership').send({ acceptTerms: true }).expect(201);
      await prisma.membership.deleteMany({ where: { userId: BigInt((await other.get('/api/auth/me')).body.id as string) } });
    });
    it('apply → pending; duplicate → 409; terms required', async () => {
      await agent.post('/api/me/membership').send({ acceptTerms: false }).expect(400);
      const r = await agent
        .post('/api/me/membership')
        .send({ acceptTerms: true, interests: ['رباتیک', 'قدرت'], applicantNote: 'علاقه دارم' })
        .expect(201);
      expect(r.body.status).toBe('pending');
      await agent.post('/api/me/membership').send({ acceptTerms: true }).expect(409);
      const mine = await agent.get('/api/me/membership').expect(200);
      expect(mine.body.interests).toEqual(['رباتیک', 'قدرت']);
    });
    it('normal users cannot review', async () => {
      await agent.get('/api/admin/memberships').expect(403);
    });
    it('admin rejects with a reason → user sees it → re-applies → admin approves → SMS', async () => {
      const list = await admin.get('/api/admin/memberships?status=pending').expect(200);
      expect(list.body.counts.pending).toBe(1);
      const id = list.body.items[0].id;
      await admin.post(`/api/admin/memberships/${id}/reject`).send({}).expect(400); // reason required
      await admin.post(`/api/admin/memberships/${id}/reject`).send({ adminNote: 'کد دانشجویی را اصلاح کنید' }).expect(201);
      await admin.post(`/api/admin/memberships/${id}/approve`).send({}).expect(409); // not pending anymore
      const mine = await agent.get('/api/me/membership').expect(200);
      expect(mine.body.adminNote).toBe('کد دانشجویی را اصلاح کنید');
      await agent.post('/api/me/membership').send({ acceptTerms: true }).expect(201);
      await admin.post(`/api/admin/memberships/${id}/approve`).send({}).expect(201);
      expect(await smsTo(app, '09130000001')).toContain('تأیید شد');
      const me = await agent.get('/api/auth/me').expect(200);
      expect(me.body.membership.status).toBe('approved');
      const logs = await admin.get(`/api/admin/audit-logs?entityType=memberships&entityId=${id}`).expect(200);
      expect(logs.body.items.map((l: { action: string }) => l.action)).toEqual(
        expect.arrayContaining(['membership.apply', 'membership.reject', 'membership.reapply', 'membership.approve']),
      );
    });
  });
});

describe('roles & permissions', () => {
  it('grant content_editor → permission shows up; expired role is ignored', async () => {
    const editor = await login(app, '09131111111');
    const me = await editor.get('/api/auth/me').expect(200);
    await editor.get('/api/admin/roles').expect(403);
    await admin.post(`/api/admin/users/${me.body.id}/roles`).send({ roleKey: 'content_editor' }).expect(201);
    const after = await editor.get('/api/auth/me').expect(200);
    expect(after.body.permissions).toContain('content.manage');
    await prisma.userRole.updateMany({ where: { userId: BigInt(me.body.id) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    app.get(RbacService).invalidate();
    const expired = await editor.get('/api/auth/me').expect(200);
    expect(expired.body.roles).toEqual([]);
  });
  it('admin (not super) cannot manage roles; super admin can edit a role', async () => {
    const a2 = await login(app, '09132222222');
    const me = await a2.get('/api/auth/me').expect(200);
    await admin.post(`/api/admin/users/${me.body.id}/roles`).send({ roleKey: 'admin' }).expect(201);
    await a2.get('/api/admin/users').expect(200); // members.view
    await a2.get('/api/admin/roles').expect(403); // users.manage_roles is super_admin only
    const roles = await admin.get('/api/admin/roles').expect(200);
    const fin = roles.body.find((r: { roleKey: string }) => r.roleKey === 'finance');
    await admin
      .put(`/api/admin/roles/${fin.id}/permissions`)
      .send({ permissions: ['payments.view', 'nope.nope'] })
      .expect(400);
    await admin
      .put(`/api/admin/roles/${fin.id}/permissions`)
      .send({ permissions: ['payments.view'] })
      .expect(200);
    await admin.put(`/api/admin/roles/${fin.id}/permissions`).send({ permissions: fin.permissions }).expect(200); // restore for later suites
    const sup = roles.body.find((r: { roleKey: string }) => r.roleKey === 'super_admin');
    await admin.put(`/api/admin/roles/${sup.id}/permissions`).send({ permissions: [] }).expect(400);
  });
  it('custom role create/delete; system role cannot be deleted', async () => {
    const r = await admin.post('/api/admin/roles').send({ roleKey: 'council_member', nameFa: 'عضو شورا' }).expect(201);
    await admin.delete(`/api/admin/roles/${r.body.id}`).expect(200);
    const roles = await admin.get('/api/admin/roles').expect(200);
    await admin.delete(`/api/admin/roles/${roles.body[0].id}`).expect(400);
  });
  it('last super admin cannot be removed; deactivation signs a user out', async () => {
    const me = await admin.get('/api/auth/me').expect(200);
    const r = await admin.delete(`/api/admin/users/${me.body.id}/roles/super_admin`).expect(400);
    expect(r.body.code).toBe('last_super_admin');
    const victim = await login(app, '09133333333');
    const v = await victim.get('/api/auth/me').expect(200);
    await admin.patch(`/api/admin/users/${v.body.id}/active`).send({ isActive: false }).expect(200);
    await victim.get('/api/auth/me').expect(401);
    await wait(1100);
    await http().post('/api/auth/otp/request').send({ phone: '09133333333' }).expect(200);
    const blocked = await http()
      .post('/api/auth/otp/verify')
      .send({ phone: '09133333333', code: lastOtp('09133333333') })
      .expect(401);
    expect(blocked.body.code).toBe('account_disabled');
  });
  it('admin finds a user by national code (blind index) and sees it decrypted', async () => {
    const r = await admin.get('/api/admin/users?q=۰۰۱۲۳۴۵۶۷۹').expect(200);
    expect(r.body.items.map((u: { phone: string }) => u.phone)).toEqual(['09130000001']);
    expect(JSON.stringify(r.body)).not.toContain('v1:');
    const one = await admin.get(`/api/admin/users/${r.body.items[0].id}`).expect(200);
    expect(one.body.user.nationalCode).toBe('0012345679');
  });
  it('admin user search finds by student id', async () => {
    const r = await admin.get('/api/admin/users?q=۴۰۳۱۲۳۴۵').expect(200);
    expect(r.body.items.map((u: { phone: string }) => u.phone)).toEqual(['09130000001']);
    const r2 = await admin.get('/api/admin/users?membership=approved').expect(200);
    expect(r2.body.items[0].phone).toBe('09130000001');
  });
});

describe('staff invites', () => {
  it('invite instructor with a prepared speaker profile → accept with the right phone', async () => {
    const sp = await prisma.speaker.create({ data: { fullNameFa: 'دکتر مریم کریمی' } });
    const res = await admin.post('/api/admin/invites').send({ phone: '09134444444', fullNameFa: 'مریم کریمی', roleKey: 'instructor', speakerId: sp.id.toString() }).expect(201);
    const token = res.body.link.split('/invite/')[1];
    expect(await smsTo(app, '09134444444')).toContain(token);
    const pv = await http().get(`/api/invites/${token}`).expect(200);
    expect(pv.body.role.roleKey).toBe('instructor');
    expect(pv.body.phoneHint).toBe('09*****4444');

    const wrong = await login(app, '09134444445');
    const w = await wrong.post(`/api/invites/${token}/accept`).expect(403);
    expect(w.body.code).toBe('phone_mismatch');

    const right = await login(app, '09134444444');
    await right.post(`/api/invites/${token}/accept`).expect(201);
    const me = await right.get('/api/auth/me').expect(200);
    expect(me.body.permissions).toContain('courses.manage_own');
    expect((await prisma.speaker.findUniqueOrThrow({ where: { id: sp.id } })).userId?.toString()).toBe(me.body.id);
    await right.post(`/api/invites/${token}/accept`).expect(400);
    // a second invite for the same, now-linked speaker is refused
    await admin.post('/api/admin/invites').send({ phone: '09134444446', fullNameFa: 'کسی', roleKey: 'instructor', speakerId: sp.id.toString() }).expect(400);
  });
  it('cancelled invite cannot be accepted', async () => {
    const res = await admin.post('/api/admin/invites').send({ phone: '09135555555', fullNameFa: 'رضا', roleKey: 'checkin_staff' }).expect(201);
    await admin.delete(`/api/admin/invites/${res.body.id}`).expect(200);
    const u = await login(app, '09135555555');
    const r = await u.post(`/api/invites/${res.body.link.split('/invite/')[1]}/accept`).expect(400);
    expect(r.body.code).toBe('invite_expired');
    const list = await admin.get('/api/admin/invites?status=accepted').expect(200);
    expect(list.body.total).toBe(1);
  });
  it('super_admin cannot be invited', () => admin.post('/api/admin/invites').send({ phone: '09135555556', fullNameFa: 'x x', roleKey: 'super_admin' }).expect(400));
});

describe('admin reference data & links', () => {
  it('faculty majors replace; FK blocks deleting a used province', async () => {
    const f = await admin.post('/api/admin/reference/faculties').send({ nameFa: 'دانشکده آزمایشی' }).expect(201);
    const majors = await http().get('/api/reference/majors').expect(200);
    await admin
      .put(`/api/admin/reference/faculties/${f.body.id}/majors`)
      .send({ majorIds: [majors.body[0].id, majors.body[1].id] })
      .expect(200);
    await admin
      .put(`/api/admin/reference/faculties/${f.body.id}/majors`)
      .send({ majorIds: [majors.body[1].id] })
      .expect(200);
    const fm = await http().get(`/api/reference/faculties/${f.body.id}/majors`).expect(200);
    expect(fm.body.map((m: { id: string }) => m.id)).toEqual([majors.body[1].id]);
    const prov = (await http().get('/api/reference/provinces')).body[0];
    const del = await admin.delete(`/api/admin/reference/provinces/${prov.id}`).expect(400);
    expect(del.body.code).toBe('in_use'); // a clear reason instead of the database's
    await admin.post('/api/admin/reference/faculties').send({ nameFa: 'دانشکده آزمایشی' }).expect(409);
  });
  it('settings + useful links', async () => {
    await admin
      .put('/api/admin/settings')
      .send({ items: [{ key: 'contact.email', valueFa: 'ieee@tabrizu.ac.ir' }, { key: 'Bad Key' }] })
      .expect(400);
    const s = await admin
      .put('/api/admin/settings')
      .send({ items: [{ key: 'contact.email', valueFa: 'ieee@tabrizu.ac.ir', valueEn: 'ieee@tabrizu.ac.ir' }] })
      .expect(200);
    expect(s.body['contact.email'].fa).toBe('ieee@tabrizu.ac.ir');
    await admin.post('/api/admin/useful-links').send({ titleFa: 'سامانه گلستان', url: 'javascript:alert(1)' }).expect(400);
    const l = await admin.post('/api/admin/useful-links').send({ titleFa: 'سامانه گلستان', url: 'https://edu.tabrizu.ac.ir', linkGroup: 'university' }).expect(201);
    await admin.delete(`/api/admin/useful-links/${l.body.id}`).expect(200);
    await http().get('/api/admin/useful-links/abc').expect(404);
  });
});
