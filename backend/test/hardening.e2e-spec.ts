/**
 * v15 security hardening — one test (or more) per hole that was found and closed:
 *  1. admin routes reachable as /api/ADMIN/… (case) bypassed the "staff only" rule and the IP allowlist
 *  2. a "roles manager" could hand out permissions they don't have (privilege escalation)
 *  3. a stolen refresh token kept working next to the real one (no reuse detection)
 *  4. SMS bombing: no per-IP or site-wide limit on texted codes
 *  5. phone / e-mail change: the old owner was never told
 *  6. registration-form files and submissions were public and could be pointed at someone else's file
 *  7. stored file URLs with ../ could make a later "delete" remove another file
 *  8. discount codes: the last use could be spent many times (courses) / twice at once (events)
 *  9. embedded videos ran unsandboxed; NODE_ENV forgotten on a server meant development mode
 * 10. open redirect after login with ?next=/%09/evil.com (frontend)
 */
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

const ENV = { ADMIN_ALLOWED_IPS: '127.0.0.1, 10.20.0.0/16', OTP_MAX_PER_IP_HOUR: '3' };
const saved: Record<string, string | undefined> = {};
for (const [k, v] of Object.entries(ENV)) {
  saved[k] = process.env[k];
  process.env[k] = v;
}

type Agent = ReturnType<typeof request.agent>;
let h: typeof import('./helpers');
let app: INestApplication;
let prisma: import('../src/prisma/prisma.service').PrismaService;
let n = 0;

const http = () => request(app.getHttpServer());
const cookies = (res: request.Response) => ([] as string[]).concat(res.headers['set-cookie'] ?? []);
const cookieValue = (res: request.Response, name: string) =>
  cookies(res)
    .find((c) => c.startsWith(`${name}=`))
    ?.split(';')[0]
    .slice(name.length + 1);
const meId = async (a: Agent) => BigInt((await a.get('/api/auth/me').expect(200)).body.id);

/** Login from its own client IP (as nginx would forward it), so the per-IP SMS limit of this suite isn't shared. */
async function loginAs(phone: string, ip = `10.20.${Math.floor(++n / 200)}.${(n % 200) + 1}`) {
  const agent = request.agent(app.getHttpServer());
  agent.set('X-Forwarded-For', ip);
  const first = await agent.post('/api/auth/otp/request').send({ phone });
  if (first.status === 429 && first.body.code === 'otp_wait') {
    await h.wait(1100); // OTP_RESEND_SEC=1 in tests
    await agent.post('/api/auth/otp/request').send({ phone }).expect(200);
  } else expect(first.status).toBe(200);
  const v = await agent
    .post('/api/auth/otp/verify')
    .send({ phone, code: h.lastOtp(phone) })
    .expect(200);
  let csrf = v.body.csrfToken as string;
  let res = v;
  if (v.body.isNew) {
    res = await agent
      .post('/api/auth/register')
      .send({ signupToken: v.body.signupToken, firstNameFa: 'سحر', lastNameFa: 'امینی', email: `h${phone}@test.local` })
      .expect(201);
    csrf = res.body.csrfToken;
  }
  agent.set('X-CSRF-Token', csrf);
  return Object.assign(agent, { loginRes: res });
}

let root: Agent;
beforeAll(async () => {
  h = await import('./helpers');
  app = await h.makeApp();
  prisma = app.get((await import('../src/prisma/prisma.service')).PrismaService);
  // a super admin of this suite's own (the seeded one logs in from every suite and would hit the per-number OTP limit)
  root = await loginAs('09379990000', '10.20.250.1');
  const superRole = await prisma.role.findUniqueOrThrow({ where: { roleKey: 'super_admin' } });
  await prisma.userRole.create({ data: { userId: await meId(root), roleId: superRole.id } });
  app.get((await import('../src/rbac/rbac.service')).RbacService).invalidate();
});
afterAll(async () => {
  // other suites count staff and super admins
  if (root) await prisma.userRole.deleteMany({ where: { userId: await meId(root) } }).catch(() => undefined);
  await app?.close();
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe('1. admin routes: no bypass through case or slashes', () => {
  it('a member without any role is refused /api/ADMIN/… exactly like /api/admin/…', async () => {
    const m = await loginAs('09370000001');
    for (const path of ['/api/admin/dashboard', '/api/ADMIN/dashboard', '/api/Admin/badges', '/api/%61dmin/dashboard']) {
      const r = await m.get(path);
      expect([403, 404]).toContain(r.status); // never 200
      expect(r.body.code).not.toBe(undefined);
    }
    expect((await m.get('/api/ADMIN/dashboard')).status).toBe(403);
  });

  it('the admin IP allowlist and no-store caching apply to the upper-case spelling too', async () => {
    const r = await root.get('/api/ADMIN/dashboard').set('X-Forwarded-For', '203.0.113.7').expect(403);
    expect(r.body.code).toBe('admin_ip_blocked');
    const ok = await root.get('/api/ADMIN/dashboard').set('X-Forwarded-For', '10.20.250.1').expect(200);
    expect(ok.headers['cache-control']).toBe('no-store');
  });
});

describe('2. roles: nobody hands out more than they hold', () => {
  let mgr: Agent;
  let mgrRoleId: string;
  let target: Agent;
  beforeAll(async () => {
    const role = await root.post('/api/admin/roles').send({ roleKey: 'hard_role_manager', nameFa: 'مدیر نقش‌ها' }).expect(201);
    mgrRoleId = role.body.id;
    await root
      .put(`/api/admin/roles/${mgrRoleId}/permissions`)
      .send({ permissions: ['users.manage_roles', 'members.view'] })
      .expect(200);
    mgr = await loginAs('09370000002');
    target = await loginAs('09370000003');
    await root
      .post(`/api/admin/users/${await meId(mgr)}/roles`)
      .send({ roleKey: 'hard_role_manager' })
      .expect(201);
  });
  afterAll(async () => {
    if (mgrRoleId) await prisma.userRole.deleteMany({ where: { roleId: BigInt(mgrRoleId) } });
  });

  it('can not add a permission it lacks to any role (not even its own)', async () => {
    const r = await mgr
      .put(`/api/admin/roles/${mgrRoleId}/permissions`)
      .send({ permissions: ['users.manage_roles', 'members.view', 'payments.refund'] })
      .expect(403);
    expect(r.body.code).toBe('beyond_own_permissions');
    // removing is fine, and keeping what it has
    await mgr
      .put(`/api/admin/roles/${mgrRoleId}/permissions`)
      .send({ permissions: ['users.manage_roles', 'members.view'] })
      .expect(200);
  });

  it('can not grant a stronger role, to itself or anyone, nor invite someone to it', async () => {
    expect(
      (
        await mgr
          .post(`/api/admin/users/${await meId(mgr)}/roles`)
          .send({ roleKey: 'content_editor' })
          .expect(403)
      ).body.code,
    ).toBe('beyond_own_permissions');
    expect(
      (
        await mgr
          .post(`/api/admin/users/${await meId(target)}/roles`)
          .send({ roleKey: 'content_editor' })
          .expect(403)
      ).body.code,
    ).toBe('beyond_own_permissions');
    expect((await mgr.post('/api/admin/invites').send({ phone: '09370000099', fullNameFa: 'دعوتی', roleKey: 'content_editor' }).expect(403)).body.code).toBe(
      'beyond_own_permissions',
    );
    // a role within its own permissions: allowed
    await mgr
      .post(`/api/admin/users/${await meId(target)}/roles`)
      .send({ roleKey: 'hard_role_manager' })
      .expect(201);
    await mgr.delete(`/api/admin/users/${await meId(target)}/roles/hard_role_manager`).expect(200);
  });

  it('can not touch the roles of a super admin', async () => {
    const rootId = await meId(root);
    expect((await mgr.post(`/api/admin/users/${rootId}/roles`).send({ roleKey: 'hard_role_manager' }).expect(403)).body.code).toBe('super_admin_only');
    expect((await mgr.delete(`/api/admin/users/${rootId}/roles/hard_role_manager`).expect(403)).body.code).toBe('super_admin_only');
  });

  it('the super admin still can do all of it', async () => {
    await root
      .post(`/api/admin/users/${await meId(target)}/roles`)
      .send({ roleKey: 'content_editor' })
      .expect(201);
    await root.delete(`/api/admin/users/${await meId(target)}/roles/content_editor`).expect(200);
  });
});

describe('3. refresh tokens: a copied token gets the session killed', () => {
  it('rotation works; the old token within the grace window is just refused; after it, the whole session is revoked', async () => {
    const a = await loginAs('09370000004');
    const t1 = cookieValue(a.loginRes, 'refresh_token')!;
    const r1 = await http().post('/api/auth/refresh').set('Cookie', `refresh_token=${t1}`).expect(200);
    const t2 = cookieValue(r1, 'refresh_token')!;
    expect(t2).not.toBe(t1);

    // two tabs refreshing together: the slower one sends t1 a moment later → 409 refresh_raced, and its cookies
    // are NOT cleared (they are the other tab's fresh ones); the browser retries with the new cookie
    const raced = await http().post('/api/auth/refresh').set('Cookie', `refresh_token=${t1}`).expect(409);
    expect(raced.body.code).toBe('refresh_raced');
    expect(cookies(raced).some((c) => /^(access_token|refresh_token)=;/.test(c))).toBe(false);
    const userId = await meId(a);
    const s = await prisma.authSession.findFirstOrThrow({ where: { userId, revokedAt: null }, orderBy: { id: 'desc' } });
    expect(s.revokedAt).toBeNull();

    // later, t1 shows up again: someone has a copy → session revoked, event logged, t2 dead too
    await prisma.authSession.update({ where: { id: s.id }, data: { rotatedAt: new Date(Date.now() - 120_000) } });
    await http().post('/api/auth/refresh').set('Cookie', `refresh_token=${t1}`).set('User-Agent', 'thief').expect(401);
    expect((await prisma.authSession.findUniqueOrThrow({ where: { id: s.id } })).revokedAt).not.toBeNull();
    expect(await prisma.securityEvent.count({ where: { eventType: 'refresh_reuse', userId } })).toBe(1);
    await http().post('/api/auth/refresh').set('Cookie', `refresh_token=${t2}`).expect(401);
    await a.get('/api/auth/me').expect(401);
  });
});

describe('4. SMS bombing', () => {
  it('one IP may ask for OTP_MAX_PER_IP_HOUR codes an hour, whatever the numbers', async () => {
    const ip = '198.51.100.23';
    for (let i = 0; i < 3; i++)
      await http()
        .post('/api/auth/otp/request')
        .set('X-Forwarded-For', ip)
        .send({ phone: `0937100000${i}` })
        .expect(200);
    const r = await http().post('/api/auth/otp/request').set('X-Forwarded-For', ip).send({ phone: '09371000009' }).expect(429);
    expect(r.body.code).toBe('otp_ip_limit');
    expect(await prisma.securityEvent.count({ where: { eventType: 'otp_ip_limit', ip } })).toBe(1);
    // another IP is not affected
    await http().post('/api/auth/otp/request').set('X-Forwarded-For', '198.51.100.24').send({ phone: '09371000009' }).expect(200);
  });

  it('the site-wide daily SMS ceiling stops sending and alerts once', async () => {
    const cfg = app.get((await import('../src/config/app-config')).AppConfig);
    const sent = await prisma.otpCode.count({ where: { channel: 'sms', createdAt: { gt: new Date(Date.now() - 86_400_000) } } });
    const orig = cfg.get.bind(cfg);
    const spy = jest.spyOn(cfg, 'get').mockImplementation(((k: string) => (k === 'OTP_MAX_SMS_PER_DAY' ? sent : orig(k as never))) as typeof cfg.get);
    try {
      const before = (await import('../src/notify/mail.service')).mailOutbox.length;
      expect((await http().post('/api/auth/otp/request').set('X-Forwarded-For', '198.51.100.50').send({ phone: '09371000020' }).expect(429)).body.code).toBe('otp_daily_limit');
      await http().post('/api/auth/otp/request').set('X-Forwarded-For', '198.51.100.51').send({ phone: '09371000021' }).expect(429);
      const { mailOutbox } = await import('../src/notify/mail.service');
      // SECURITY_ALERT_EMAIL isn't set in this suite, so no mail; the event is logged on each refusal
      expect(mailOutbox.length).toBe(before);
      expect(await prisma.securityEvent.count({ where: { eventType: 'otp_global_limit' } })).toBe(2);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('5. changing the phone or e-mail tells the old one', () => {
  it('the old number gets an SMS and the change is in the security log', async () => {
    const a = await loginAs('09370000005');
    await a.post('/api/auth/phone/request').send({ phone: '09370000006' }).expect(200);
    await a
      .post('/api/auth/phone/confirm')
      .send({ phone: '09370000006', code: h.lastOtp('09370000006') })
      .expect(200);
    expect(await h.smsTo(app, '09370000005')).toMatch(/عوض شد/);
    expect(await prisma.securityEvent.count({ where: { eventType: 'phone_changed', target: '09370000005' } })).toBe(1);
  });
});

describe('6. private uploads (form files, submissions)', () => {
  let owner: Agent, other: Agent;
  let url: string;
  const pdf = Buffer.from('%PDF-1.7\nstudent card');
  const pathOf = (u: string) => new URL(u).pathname;
  let eventSlug: string;
  let fieldId: bigint;

  beforeAll(async () => {
    owner = await loginAs('09370000007');
    other = await loginAs('09370000008');
    const rootId = await meId(root);
    const day = 86_400_000;
    const e = await prisma.event.create({
      data: {
        slug: `hard-form-${Date.now()}`,
        eventType: 'workshop',
        titleFa: 'کارگاه آزمایشی',
        startsAt: new Date(Date.now() + 10 * day),
        endsAt: new Date(Date.now() + 11 * day),
        createdBy: rootId,
        status: 'published',
        submissionsCloseAt: new Date(Date.now() + 5 * day),
      },
    });
    eventSlug = e.slug;
    fieldId = (await prisma.eventFormField.create({ data: { eventId: e.id, labelFa: 'کارت دانشجویی', fieldType: 'file', isRequired: true } })).id;
  });
  // other suites count the published events
  afterAll(() => prisma.event.update({ where: { slug: eventSlug }, data: { status: 'draft' } }));

  it('uploads are stored privately, with the uploader in the URL', async () => {
    const r = await owner.post('/api/me/uploads/form').attach('file', pdf, 'card.pdf').expect(201);
    url = r.body.url;
    expect(url).toMatch(new RegExp(`/api/files/forms/${await meId(owner)}/\\d{4}/\\d{2}/[A-Za-z0-9_-]{16}\\.pdf$`));
    const { existsSync } = await import('node:fs');
    const { join } = await import('node:path');
    const key = url.split('/api/files/')[1];
    expect(existsSync(join(process.env.LOCAL_STORAGE_DIR!, key))).toBe(false); // not in the public folder
  });

  it('only the uploader can open it; others get 404 (logged), anonymous 401', async () => {
    const mine = await owner.get(pathOf(url)).expect(200);
    expect(mine.headers['content-type']).toBe('application/pdf');
    expect(mine.headers['cache-control']).toBe('private, no-store');
    expect(mine.headers['x-content-type-options']).toBe('nosniff');
    expect(mine.headers['content-security-policy']).toMatch(/default-src 'none'/);
    await other.get(pathOf(url)).expect(404);
    expect(await prisma.securityEvent.count({ where: { eventType: 'file_denied', userId: await meId(other) } })).toBeGreaterThan(0);
    await http().get(pathOf(url)).expect(401);
  });

  it("someone else's file can't be attached to my registration or submission", async () => {
    await other
      .post(`/api/events/${eventSlug}/register`)
      .send({ answers: [{ fieldId: fieldId.toString(), value: url }] })
      .expect(400);
    await other
      .post(`/api/events/${eventSlug}/register`)
      .send({ answers: [{ fieldId: fieldId.toString(), value: 'https://evil.example/x.pdf' }] })
      .expect(400);
    const sub = await owner.post('/api/me/uploads/submission').attach('file', pdf, 'p.pdf').expect(201);
    await other
      .post(`/api/events/${eventSlug}/submissions`)
      .send({ title: 'اثر دزدیده', abstract: 'چکیدهٔ این اثر برای آزمون امنیتی است و باید رد شود.', fileUrl: sub.body.url })
      .expect(400);
  });

  it('the event manager can open a file used in a registration; a plain member still can not', async () => {
    await owner
      .post(`/api/events/${eventSlug}/register`)
      .send({ answers: [{ fieldId: fieldId.toString(), value: url }] })
      .expect(201);
    await root.get(pathOf(url)).expect(200);
    await other.get(pathOf(url)).expect(404);
  });

  it('old public links /files/forms/… are no longer served from the public folder', async () => {
    const { mkdirSync, writeFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const key = 'forms/2025/01/AbCdEfGhIjKlMnOp.pdf';
    mkdirSync(join(process.env.LOCAL_STORAGE_DIR!, 'forms/2025/01'), { recursive: true });
    writeFileSync(join(process.env.LOCAL_STORAGE_DIR!, key), pdf);
    const r = await http().get(`/files/${key}`).expect(302);
    expect(r.headers.location).toMatch(/\/api\/files\/forms\/2025\/01\/AbCdEfGhIjKlMnOp\.pdf$/);
    await http().get('/files/forms/../avatars/x.pdf').expect(404);
    // the legacy route: an ordinary member who isn't linked to it gets nothing
    await other.get('/api/files/forms/2025/01/AbCdEfGhIjKlMnOp.pdf').expect(404);
  });
});

describe('7. stored file URLs can not reach outside their file', () => {
  it('keyFromUrl only accepts keys this service makes', async () => {
    const { StorageService, isOwnFileUrl } = await import('../src/storage/storage.service');
    const st = app.get(StorageService);
    expect(st.keyFromUrl(st.url('attachments/2026/01/AbCdEfGhIjKlMnOp.pdf'))).toBe('attachments/2026/01/AbCdEfGhIjKlMnOp.pdf');
    expect(st.keyFromUrl(st.url('attachments/../images/2026/01/AbCdEfGhIjKlMnOp.webp'))).toBeNull();
    expect(st.keyFromUrl(st.url('attachments/2026/01/%2e%2e%2fx.pdf'))).toBeNull();
    expect(st.keyFromUrl(st.url('certificates/TBZ_000042-lx5k.pdf'))).toBe('certificates/TBZ_000042-lx5k.pdf');
    expect(isOwnFileUrl(st, st.url('attachments/2026/01/AbCdEfGhIjKlMnOp.zip'), 'attachments')).toBe(true);
    expect(isOwnFileUrl(st, st.url('attachments/../images/2026/01/AbCdEfGhIjKlMnOp.webp'), 'attachments')).toBe(false);
    expect(isOwnFileUrl(st, st.url('images/2026/01/AbCdEfGhIjKlMnOp.webp'), 'attachments')).toBe(false);
  });

  it("removing an attachment doesn't delete a file another lesson (or another course) still uses", async () => {
    const lesson = async (slug: string) => {
      const c = await prisma.course.create({ data: { slug: `${slug}-${Date.now()}`, titleFa: 'دورهٔ آزمایشی پیوست', status: 'draft' } });
      const sec = await prisma.courseSection.create({ data: { courseId: c.id, titleFa: 'بخش', sortOrder: 0 } });
      return (await prisma.courseLesson.create({ data: { sectionId: sec.id, titleFa: 'درس', sortOrder: 0 } })).id;
    };
    const [a, b] = [await lesson('hard-att-a'), await lesson('hard-att-b')];
    const up = await root.post('/api/admin/uploads/attachment').attach('file', Buffer.from('%PDF-1.7\nslides'), 'slides.pdf').expect(201);
    const url = up.body.url as string; // private:attachments/…
    const priv = app.get((await import('../src/storage/storage.service')).PrivateStorage);
    const stored = () => priv.size(url.slice('private:'.length));
    const ia = await root.post(`/api/admin/lessons/${a}/attachments`).send({ title: 'اسلاید', fileUrl: url }).expect(201);
    // the same file attached to another course's lesson
    const ib = await root.post(`/api/admin/lessons/${b}/attachments`).send({ title: 'اسلاید', fileUrl: url }).expect(201);
    await root.delete(`/api/admin/attachments/${ib.body.id}`).expect(200);
    expect(await stored()).not.toBeNull(); // still there for lesson a
    await root.delete(`/api/admin/attachments/${ia.body.id}`).expect(200);
    expect(await stored()).toBeNull(); // the last one takes the file with it
  });
});

describe('8. discount codes: the last use is spent once', () => {
  it('courses: two people start paying with the last use — only the first payment is verified', async () => {
    const course = await prisma.course.create({
      data: { slug: `hard-course-${Date.now()}`, titleFa: 'دورهٔ آزمایشی تخفیف', status: 'published', publishedAt: new Date(), price: 2_000_000n },
    });
    const code = `HARD${Date.now().toString(36).toUpperCase()}`;
    await prisma.discountCode.create({ data: { code, percentOff: 50, appliesTo: 'courses', maxUses: 1 } });
    const a = await loginAs('09370000010');
    const b = await loginAs('09370000011');
    const ea = await a.post(`/api/courses/${course.slug}/enroll`).send({ discountCode: code }).expect(201);
    const eb = await b.post(`/api/courses/${course.slug}/enroll`).send({ discountCode: code }).expect(201); // both still fit at this point
    expect(ea.body.enrollment.amount).toBe('1000000');
    const pay = (u: string) =>
      http()
        .get(`/api/payments/callback?Authority=${u.split('/').pop()}&Status=OK`)
        .expect(302);
    expect((await pay(ea.body.payUrl)).headers.location).toMatch(/payment=success/);
    const second = await pay(eb.body.payUrl);
    expect(second.headers.location).toMatch(/payment=failed.*reason=discount_used_up/);
    expect((await prisma.discountCode.findUniqueOrThrow({ where: { code } })).usedCount).toBe(1);
    const pb = await prisma.payment.findFirstOrThrow({ where: { userId: await meId(b) }, orderBy: { id: 'desc' } });
    expect(pb.status).toBe('failed');
    // and paying again for it is refused up front
    const enr = await prisma.enrollment.findFirstOrThrow({ where: { userId: await meId(b), courseId: course.id } });
    expect((await b.post(`/api/me/enrollments/${enr.id}/pay`)).body.code).toBe('discount_used_up');
    await prisma.course.update({ where: { id: course.id }, data: { status: 'draft' } }); // other suites count published courses
  });

  it('takeDiscountUse is atomic: the second taker of the last use is refused', async () => {
    const { takeDiscountUse } = await import('../src/events/registrations.service');
    const d = await prisma.discountCode.create({ data: { code: `RACE${Date.now().toString(36).toUpperCase()}`, amountOff: 10_000n, appliesTo: 'all', maxUses: 1 } });
    const results = await Promise.allSettled([0, 1, 2].map(() => prisma.$transaction((tx) => takeDiscountUse(tx, d.id))));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await prisma.discountCode.findUniqueOrThrow({ where: { id: d.id } })).usedCount).toBe(1);
  });
});

describe('9. smaller things', () => {
  it('embedded videos are sandboxed, whatever sandbox the editor sent', async () => {
    const { sanitizeBody } = await import('../src/common/utils/html');
    const out = sanitizeBody('<iframe src="https://www.aparat.com/video/video/embed/videohash/x" sandbox="allow-top-navigation allow-forms"></iframe>');
    expect(out).toMatch(/sandbox="allow-scripts allow-same-origin allow-presentation"/);
    expect(out).not.toMatch(/allow-top-navigation|allow-forms/);
    expect(sanitizeBody('<iframe src="https://evil.example/x"></iframe>')).not.toMatch(/evil/);
  });

  it('a server that forgot NODE_ENV refuses to start instead of running in development mode', async () => {
    const { validateEnv } = await import('../src/config/env');
    const base = {
      DATABASE_URL: 'postgresql://ieee_app:x@localhost/ieee',
      JWT_ACCESS_SECRET: 'Zq8vN2kLp9xR4wZ8mB3cF6hJ1sD5gT0yEaa',
      JWT_SIGNUP_SECRET: 'Hq4jK8nP2qW6eR9tY3uI7oA1sD5fG0zXcbb',
      OTP_SECRET: 'Mq3bV7cX1zL5kJ9hG2fD6sA0pO4iU8yTrcc',
      PII_KEY: Buffer.alloc(32, 9).toString('base64'),
    };
    expect(() => validateEnv({ ...base, APP_URL: 'https://ieee-tabriz.ir' })).toThrow(/NODE_ENV: not set/);
    expect(validateEnv({ ...base, APP_URL: 'http://localhost:3001' }).NODE_ENV).toBe('development');
    expect(validateEnv({ ...base, NODE_ENV: 'development', APP_URL: 'https://staging.ieee-tabriz.ir' }).NODE_ENV).toBe('development'); // on purpose
  });

  it('staging: production rules stay on, only console SMS/mail and test payments are let through', async () => {
    const { validateEnv } = await import('../src/config/env');
    const prod = {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://ieee_app:x@localhost/ieee',
      JWT_ACCESS_SECRET: 'Zq8vN2kLp9xR4wZ8mB3cF6hJ1sD5gT0yEaa',
      JWT_SIGNUP_SECRET: 'Hq4jK8nP2qW6eR9tY3uI7oA1sD5fG0zXcbb',
      OTP_SECRET: 'Mq3bV7cX1zL5kJ9hG2fD6sA0pO4iU8yTrcc',
      PII_KEY: Buffer.alloc(32, 9).toString('base64'),
      APP_URL: 'https://ieee.example',
      API_PUBLIC_URL: 'https://api.ieee.example/api',
      PUBLIC_FILES_URL: 'https://api.ieee.example/files',
      CORS_ORIGINS: 'https://ieee.example',
      COOKIE_SECURE: 'true',
      SMS_DRIVER: 'console',
      MAIL_DRIVER: 'console',
      PAYMENT_DRIVER: 'mock',
    };
    expect(() => validateEnv(prod)).toThrow(/SMS_DRIVER[\s\S]*PAYMENT_DRIVER/);
    const staging = validateEnv({ ...prod, APP_STAGE: 'staging' });
    expect(staging.APP_STAGE).toBe('staging');
    expect(validateEnv({ ...prod, APP_STAGE: 'staging', PAYMENT_DRIVER: 'zarinpal_sandbox', ZARINPAL_MERCHANT_ID: 'x' }).PAYMENT_DRIVER).toBe('zarinpal_sandbox');
    // everything else production enforces still holds
    expect(() => validateEnv({ ...prod, APP_STAGE: 'staging', COOKIE_SECURE: 'false' })).toThrow(/COOKIE_SECURE/);
    expect(() => validateEnv({ ...prod, APP_STAGE: 'staging', APP_URL: 'http://ieee.example' })).toThrow(/APP_URL/);
    expect(() => validateEnv({ ...prod, APP_STAGE: 'staging', VOD_DRIVER: 'local' })).toThrow(/VOD_DRIVER/);
    expect(() => validateEnv({ ...prod, APP_STAGE: 'staging', DATABASE_URL: 'postgresql://postgres:postgres@localhost/ieee' })).toThrow(/DATABASE_URL/);
    // and it is a production setting only
    expect(() => validateEnv({ ...prod, NODE_ENV: 'development', APP_STAGE: 'staging' })).toThrow(/APP_STAGE/);
  });
});

describe('10. frontend: ?next= after login stays on the site', () => {
  it('safeNext refuses tab/newline/backslash tricks and foreign origins', async () => {
    // loaded from source, not imported: an import would pull frontend/ into the backend's TypeScript project
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const ts = await import('typescript');
    const src = readFileSync(join(__dirname, '../../frontend/src/components/layout/nav.ts'), 'utf8');
    const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const mod = { exports: {} as { safeNext: (n: string | null | undefined, f?: string) => string } };
    new Function('module', 'exports', js)(mod, mod.exports);
    const { safeNext } = mod.exports;
    for (const bad of [
      '//evil.com',
      '/\t/evil.com',
      '/\n/evil.com',
      '/\r/evil.com',
      '/\\evil.com',
      '/\\/evil.com',
      'https://evil.com',
      'javascript:alert(1)',
      '/login?next=/x',
      '/signup',
    ])
      expect(safeNext(bad)).toBe('/account');
    expect(safeNext('/events/ai-day?tab=2#top')).toBe('/events/ai-day?tab=2#top');
    expect(safeNext('/%2F/evil.com')).toBe('/%2F/evil.com'); // stays a path on our site
    expect(safeNext(null)).toBe('/account');
  });
});

describe('11. git history', () => {
  it('no secrets anywhere in the history (npm run security:secrets)', async () => {
    const { execFileSync } = await import('node:child_process');
    const { join } = await import('node:path');
    expect(() => execFileSync(process.execPath, [join(__dirname, '../scripts/scan-secrets.js')], { cwd: join(__dirname, '..'), stdio: 'pipe' })).not.toThrow();
  });
});
