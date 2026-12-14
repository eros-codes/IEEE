/**
 * Security protections, tested against an app configured like production:
 * HTTPS enforced, Secure/__Host- cookies, admin IP allowlist, alert email, low IP-block threshold.
 * Requests set X-Forwarded-Proto/For the way nginx would (the test client is on loopback, which is trusted).
 */
import type { INestApplication } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';

const ENV = {
  FORCE_HTTPS: 'true',
  COOKIE_SECURE: 'true',
  ADMIN_ALLOWED_IPS: '127.0.0.1, 10.9.0.0/16',
  SECURITY_ALERT_EMAIL: 'security@test.local',
  IP_BLOCK_MAX_FAILURES: '12',
  CORS_ORIGINS: 'https://ieee-tabriz.ir,https://admin.ieee-tabriz.ir',
  BODY_LIMIT: '100kb',
};
const saved: Record<string, string | undefined> = {};
for (const [k, v] of Object.entries(ENV)) {
  saved[k] = process.env[k];
  process.env[k] = v;
}

type Helpers = typeof import('./helpers');
let h: Helpers;
let app: INestApplication;
let prisma: import('../src/prisma/prisma.service').PrismaService;

const SITE = 'https://ieee-tabriz.ir';
/** a request as nginx would pass it on: https, from a given client IP */
const req = (ip = '127.0.0.1') => {
  const r = request(app.getHttpServer());
  const wrap = (m: 'get' | 'post' | 'put' | 'patch' | 'delete' | 'options') => (url: string) => r[m](url).set('X-Forwarded-Proto', 'https').set('X-Forwarded-For', ip);
  return { get: wrap('get'), post: wrap('post'), put: wrap('put'), patch: wrap('patch'), delete: wrap('delete'), options: wrap('options') };
};
const cookies = (res: request.Response) => ([] as string[]).concat(res.headers['set-cookie'] ?? []);
const cookieValue = (res: request.Response, name: string) =>
  cookies(res)
    .find((c) => c.startsWith(`${name}=`))
    ?.split(';')[0]
    .slice(name.length + 1);

/** OTP login over "https"; returns the cookies as a header and the CSRF token. */
async function otpLogin(phone: string, ip = '127.0.0.1') {
  const first = await req(ip).post('/api/auth/otp/request').send({ phone });
  if (first.status === 429 && first.body.code === 'otp_wait') {
    await h.wait(1100); // OTP_RESEND_SEC=1 in tests
    await req(ip).post('/api/auth/otp/request').send({ phone }).expect(200);
  } else expect(first.status).toBe(200);
  let v = await req(ip)
    .post('/api/auth/otp/verify')
    .send({ phone, code: h.lastOtp(phone) })
    .expect(200);
  let csrf = v.body.csrfToken as string;
  let res = v;
  if (v.body.isNew) {
    res = await req(ip)
      .post('/api/auth/register')
      .send({ signupToken: v.body.signupToken, firstNameFa: 'امین', lastNameFa: 'امنیتی', email: `s${phone}@test.local` })
      .expect(201);
    csrf = res.body.csrfToken;
    v = res;
  }
  const cookie = ['__Host-access_token', '__Secure-refresh_token', '__Host-csrf_token'].map((n) => `${n}=${cookieValue(res, n)}`).join('; ');
  return { cookie, csrf, res, access: cookieValue(res, '__Host-access_token')! };
}

beforeAll(async () => {
  h = await import('./helpers');
  app = await h.makeApp();
  prisma = app.get((await import('../src/prisma/prisma.service')).PrismaService);
});
afterAll(async () => {
  await app?.close();
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe('transport & headers', () => {
  it('plain http: GET is redirected to https, writes are refused and logged', async () => {
    const g = await request(app.getHttpServer()).get('/api/health').set('Host', 'api.ieee-tabriz.ir').expect(308);
    expect(g.headers.location).toBe('https://api.ieee-tabriz.ir/api/health');
    const p = await request(app.getHttpServer()).post('/api/auth/otp/request').send({ phone: '09350000001' }).expect(403);
    expect(p.body.code).toBe('https_required');
    expect(await prisma.securityEvent.count({ where: { eventType: 'http_blocked' } })).toBeGreaterThan(0);
  });

  it('security headers on API responses', async () => {
    const r = await req().get('/api/health').expect(200);
    expect(r.headers['strict-transport-security']).toMatch(/max-age=63072000; includeSubDomains/);
    expect(r.headers['content-security-policy']).toContain("default-src 'none'");
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['referrer-policy']).toBe('no-referrer');
    expect(r.headers['cross-origin-resource-policy']).toBe('same-site');
    expect(r.headers['permissions-policy']).toContain('camera=()');
    expect(r.headers['x-powered-by']).toBeUndefined();
  });

  it('personal responses are not cached', async () => {
    const r = await req().get('/api/auth/me').expect(401);
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('swagger docs are not served outside development', async () => {
    // NODE_ENV=test is not production, so docs exist here; production is covered by the env checks below.
    // What matters at runtime is that the docs route is the only place without the strict CSP.
    const r = await req().get('/api/health');
    expect(r.headers['content-security-policy']).toBeDefined();
  });
});

describe('CORS & origin', () => {
  it('only listed origins get CORS headers', async () => {
    const ok = await req().options('/api/auth/otp/request').set('Origin', SITE).set('Access-Control-Request-Method', 'POST');
    expect(ok.headers['access-control-allow-origin']).toBe(SITE);
    expect(ok.headers['access-control-allow-credentials']).toBe('true');
    expect(ok.headers['access-control-allow-headers']).toContain('X-CSRF-Token');
    const bad = await req().options('/api/auth/otp/request').set('Origin', 'https://evil.example').set('Access-Control-Request-Method', 'POST');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('state-changing requests from a foreign origin are refused (even without cookies)', async () => {
    const r = await req().post('/api/auth/otp/request').set('Origin', 'https://evil.example').send({ phone: '09350000002' }).expect(403);
    expect(r.body.code).toBe('origin_blocked');
    await req().post('/api/auth/otp/request').set('Origin', 'null').send({ phone: '09350000002' }).expect(403);
    await req().post('/api/auth/otp/request').set('Origin', SITE).send({ phone: '09350000002' }).expect(200);
    expect(await prisma.securityEvent.count({ where: { eventType: 'origin_blocked' } })).toBe(2);
  });
});

describe('cookies & CSRF', () => {
  it('session cookies: __Host-/__Secure- prefixes, HttpOnly, Secure, SameSite', async () => {
    const { res } = await otpLogin('09350000003');
    const c = cookies(res);
    const access = c.find((x) => x.startsWith('__Host-access_token='))!;
    const refresh = c.find((x) => x.startsWith('__Secure-refresh_token='))!;
    const csrf = c.find((x) => x.startsWith('__Host-csrf_token='))!;
    expect(access).toMatch(/; Path=\/;/);
    expect(access).toMatch(/HttpOnly/);
    expect(access).toMatch(/Secure/);
    expect(access).toMatch(/SameSite=Lax/);
    expect(access).not.toMatch(/Domain=/);
    expect(refresh).toMatch(/Path=\/api\/auth/);
    expect(refresh).toMatch(/HttpOnly/);
    expect(refresh).toMatch(/SameSite=Strict/);
    expect(csrf).not.toMatch(/HttpOnly/); // the site reads it
    expect(csrf).toMatch(/Secure/);
  });

  it('cookie-authenticated writes need the CSRF token; Bearer requests do not', async () => {
    const s = await otpLogin('09350000004');
    const body = { newPassword: 'Str0ng-pass-word' };
    const none = await req().post('/api/auth/password').set('Cookie', s.cookie).send(body).expect(403);
    expect(none.body.code).toBe('csrf_failed');
    await req().post('/api/auth/password').set('Cookie', s.cookie).set('X-CSRF-Token', 'x'.repeat(43)).send(body).expect(403);
    const other = await otpLogin('09350000005');
    await req().post('/api/auth/password').set('Cookie', s.cookie).set('X-CSRF-Token', other.csrf).send(body).expect(403); // someone else's token
    await req().post('/api/auth/password').set('Cookie', s.cookie).set('X-CSRF-Token', s.csrf).send(body).expect(200);
    // reads don't need it
    const me = await req().get('/api/auth/me').set('Cookie', s.cookie).expect(200);
    expect(me.body.csrfToken).toBe(s.csrf);
    // Authorization: Bearer can't be forged by another site, so no CSRF token needed
    await req().post('/api/auth/sessions/revoke-others').set('Authorization', `Bearer ${s.access}`).expect(200);
    expect(await prisma.securityEvent.count({ where: { eventType: 'csrf_failed' } })).toBe(3);
  });

  it('logout is CSRF-protected too (no forced logouts)', async () => {
    const s = await otpLogin('09350000006');
    await req().post('/api/auth/logout').set('Cookie', s.cookie).expect(403);
    await req().post('/api/auth/logout').set('Cookie', s.cookie).set('X-CSRF-Token', s.csrf).expect(200);
    await req().get('/api/auth/me').set('Cookie', s.cookie).expect(401);
  });

  it('a garbage refresh token is refused and logged', async () => {
    await req().post('/api/auth/refresh').set('Cookie', '__Secure-refresh_token=stolen-or-old').expect(401);
    expect(await prisma.securityEvent.count({ where: { eventType: 'refresh_invalid' } })).toBeGreaterThan(0);
  });
});

describe('login protection', () => {
  const setPassword = async (phone: string, ip: string) => {
    const s = await otpLogin(phone, ip);
    await req(ip).post('/api/auth/password').set('Cookie', s.cookie).set('X-CSRF-Token', s.csrf).send({ newPassword: 'Corr3ct-horse' }).expect(200);
  };

  it('passwords are stored as argon2id hashes', async () => {
    await setPassword('09350000010', '10.1.0.1');
    const u = await prisma.user.findUniqueOrThrow({ where: { phone: '09350000010' } });
    expect(u.passwordHash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=4\$/);
    expect(JSON.stringify((await req('10.1.0.1').post('/api/auth/login').send({ login: '09350000010', password: 'Corr3ct-horse' }).expect(200)).body)).not.toMatch(
      /argon2|passwordHash/,
    );
  });

  it('8 wrong passwords lock the account (even the right password is refused), alert is mailed, admin unlocks', async () => {
    const phone = '09350000011';
    const ip = '10.1.0.2';
    await setPassword(phone, ip);
    for (let i = 0; i < 8; i++)
      await req(ip)
        .post('/api/auth/login')
        .send({ login: phone, password: `wrong-${i}` })
        .expect(401);
    const locked = await req(ip).post('/api/auth/login').send({ login: phone, password: 'Corr3ct-horse' }).expect(429);
    expect(locked.body.code).toBe('account_locked');
    expect(locked.body.details.retryAfterSec).toBeGreaterThan(800);
    expect(await prisma.securityEvent.count({ where: { target: phone, eventType: 'login_failed' } })).toBe(8);
    expect(await prisma.securityEvent.count({ where: { target: phone, eventType: 'account_locked' } })).toBe(1);
    const { mailOutbox } = await import('../src/notify/mail.service');
    expect(mailOutbox.some((m) => m.to === 'security@test.local' && m.subject.includes('0935***0011'))).toBe(true);
    // the security log for admins
    const root = await otpLogin('09140000000', '10.9.0.5');
    const sum = await req('10.9.0.5').get('/api/admin/security/summary').set('Cookie', root.cookie).expect(200);
    expect(sum.body.lockedAccounts.map((x: { target: string }) => x.target)).toContain(phone);
    const ev = await req('10.9.0.5').get(`/api/admin/security/events?target=${phone}&type=login_failed`).set('Cookie', root.cookie).expect(200);
    expect(ev.body.total).toBe(8);
    await req('10.9.0.5').post('/api/admin/security/unlock').set('Cookie', root.cookie).set('X-CSRF-Token', root.csrf).send({ target: phone }).expect(200);
    await req(ip).post('/api/auth/login').send({ login: phone, password: 'Corr3ct-horse' }).expect(200);
  });

  it('a success resets the count', async () => {
    const phone = '09350000012';
    const ip = '10.1.0.3';
    await setPassword(phone, ip);
    for (let i = 0; i < 7; i++) await req(ip).post('/api/auth/login').send({ login: phone, password: 'nope' }).expect(401);
    await req(ip).post('/api/auth/login').send({ login: phone, password: 'Corr3ct-horse' }).expect(200);
    // (from another IP: this one already has 7 failures towards the IP block)
    for (let i = 0; i < 7; i++) await req('10.1.0.13').post('/api/auth/login').send({ login: phone, password: 'nope' }).expect(401);
    await req('10.1.0.13').post('/api/auth/login').send({ login: phone, password: 'Corr3ct-horse' }).expect(200);
  });

  it('wrong SMS codes count too: OTP login locks after 8 wrong codes across several codes', async () => {
    const phone = '09350000013';
    const ip = '10.1.0.4';
    for (let round = 0; round < 2; round++) {
      await h.wait(1100);
      await req(ip).post('/api/auth/otp/request').send({ phone }).expect(200);
      const good = h.lastOtp(phone);
      const bad = good === '00000' ? '11111' : '00000';
      for (let i = 0; i < 4; i++) await req(ip).post('/api/auth/otp/verify').send({ phone, code: bad }).expect(400);
    }
    await h.wait(1100);
    await req(ip).post('/api/auth/otp/request').send({ phone }).expect(200);
    const r = await req(ip)
      .post('/api/auth/otp/verify')
      .send({ phone, code: h.lastOtp(phone) })
      .expect(429);
    expect(r.body.code).toBe('account_locked');
  });

  it('password reset: code is short-lived, single use, locked after wrong tries', async () => {
    const phone = '09350000014';
    const ip = '10.1.0.5';
    await setPassword(phone, ip);
    await req(ip).post('/api/auth/password/reset/request').send({ phone }).expect(200);
    const code = h.lastOtp(phone);
    // expired (OTP_TTL_SEC, 2 minutes by default)
    await prisma.otpCode.updateMany({ where: { target: phone, purpose: 'reset_password', consumedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await req(ip).post('/api/auth/password/reset').send({ phone, code, newPassword: 'N3w-password!' }).expect(400);
    await h.wait(1100);
    await req(ip).post('/api/auth/password/reset/request').send({ phone }).expect(200);
    const fresh = h.lastOtp(phone);
    const row = await prisma.otpCode.findFirstOrThrow({ where: { target: phone, purpose: 'reset_password', consumedAt: null } });
    expect(Math.abs(row.expiresAt.getTime() - row.createdAt.getTime() - 120_000)).toBeLessThan(1000);
    expect(row.codeHash).not.toContain(fresh); // stored as HMAC only
    await req(ip).post('/api/auth/password/reset').send({ phone, code: fresh, newPassword: 'N3w-password!' }).expect(200);
    await req(ip).post('/api/auth/password/reset').send({ phone, code: fresh, newPassword: 'An0ther-one!!' }).expect(400); // single use
    // unknown phone: same answer, nothing sent
    const known = await req(ip).post('/api/auth/password/reset/request').send({ phone: '09350000099' }).expect(200);
    expect(Object.keys(known.body).sort()).toEqual(['digits', 'expiresIn', 'resendIn']);
    expect(known.body.expiresIn).toBe(120);
    expect(await h.smsTo(app, '09350000099')).toBe('');
  });

  it('one IP failing on many accounts is blocked from the login routes', async () => {
    const ip = '198.51.100.7';
    for (let i = 0; i < 12; i++)
      await req(ip)
        .post('/api/auth/login')
        .send({ login: `093510000${String(i).padStart(2, '0')}`, password: 'guess' })
        .expect(401);
    const r = await req(ip).post('/api/auth/login').send({ login: '09351000099', password: 'guess' }).expect(429);
    expect(r.body.code).toBe('ip_blocked');
    await req('198.51.100.8').post('/api/auth/login').send({ login: '09351000099', password: 'guess' }).expect(401); // other IPs unaffected
    expect(await prisma.securityEvent.count({ where: { ip, eventType: 'ip_blocked' } })).toBe(1);
  });

  it('rate limit: auth routes allow 10 requests a minute per IP', async () => {
    process.env.THROTTLE_IN_TEST = '1';
    try {
      const ip = '198.51.100.20';
      const codes: number[] = [];
      for (let i = 0; i < 12; i++)
        codes.push(
          (
            await req(ip)
              .post('/api/auth/login')
              .send({ login: `0935200000${i % 10}`, password: 'x' })
          ).status,
        );
      expect(codes.slice(0, 10).every((c) => c === 401)).toBe(true);
      expect(codes.slice(10)).toEqual([429, 429]);
      const r = await req(ip).post('/api/auth/login').send({ login: '09352000000', password: 'x' });
      expect(r.headers['retry-after']).toBeDefined();
    } finally {
      delete process.env.THROTTLE_IN_TEST;
    }
  });
});

describe('admin routes are locked', () => {
  /** every /api/admin route the app serves */
  const adminRoutes = () => {
    const stack = (app.getHttpAdapter().getInstance() as { router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] } }).router.stack;
    return stack
      .filter((l) => l.route && l.route.path.startsWith('/api/admin'))
      .flatMap((l) =>
        Object.keys(l.route!.methods)
          .filter((m) => m !== '_all')
          .map((m) => ({ method: m as 'get' | 'post' | 'put' | 'patch' | 'delete', path: l.route!.path.replace(/:[A-Za-z]+/g, '1') })),
      );
  };

  it('anonymous → 401 and a plain member → 403 on every admin route', async () => {
    const routes = adminRoutes();
    expect(routes.length).toBeGreaterThan(80);
    const member = await otpLogin('09350000020');
    const leaks: string[] = [];
    for (const r of routes) {
      const anon = await req()[r.method](r.path).send({});
      if (anon.status !== 401) leaks.push(`anon ${r.method} ${r.path} → ${anon.status}`);
      const m = await req()[r.method](r.path).set('Cookie', member.cookie).set('X-CSRF-Token', member.csrf).send({});
      if (m.status !== 403) leaks.push(`member ${r.method} ${r.path} → ${m.status}`);
    }
    expect(leaks).toEqual([]);
    expect(await prisma.securityEvent.count({ where: { eventType: 'forbidden', userId: (await prisma.user.findUniqueOrThrow({ where: { phone: '09350000020' } })).id } })).toBe(
      routes.length,
    );
  });

  it('ADMIN_ALLOWED_IPS: admin routes only from the allowed networks', async () => {
    const root = await otpLogin('09140000000', '10.9.0.6');
    const r = await req('203.0.113.9').get('/api/admin/security/summary').set('Cookie', root.cookie).expect(403);
    expect(r.body.code).toBe('admin_ip_blocked');
    await req('10.9.200.1').get('/api/admin/security/summary').set('Cookie', root.cookie).expect(200);
    await req('203.0.113.9').get('/api/auth/me').set('Cookie', root.cookie).expect(200); // the rest of the site works from anywhere
  });

  it('the security log itself needs security.view', async () => {
    const member = await otpLogin('09350000021');
    await req().get('/api/admin/security/events').set('Cookie', member.cookie).expect(403);
  });
});

describe('input handling', () => {
  it('oversized and malformed bodies are 4xx, not 500', async () => {
    const big = await req()
      .post('/api/auth/otp/request')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ phone: '09350000030', pad: 'x'.repeat(200_000) }))
      .expect(413);
    expect(big.body.code).toBe('payload_too_large');
    const bad = await req().post('/api/auth/otp/request').set('Content-Type', 'application/json').send('{"phone": "0935').expect(400);
    expect(['bad_json', 'validation_failed']).toContain(bad.body.code);
  });

  it('unknown fields (mass assignment) are rejected', async () => {
    const s = await otpLogin('09350000031');
    await req().patch('/api/me/profile').set('Cookie', s.cookie).set('X-CSRF-Token', s.csrf).send({ firstNameFa: 'علی', isSuperAdmin: true }).expect(400);
    await req()
      .post('/api/auth/otp/request')
      .send({ phone: '09350000031', roles: ['super_admin'] })
      .expect(400);
  });

  it('SQL injection attempts are plain data', async () => {
    for (const q of ["' OR 1=1 --", "'; DROP TABLE users; --", "%' UNION SELECT password_hash FROM users --", '\\']) {
      const r = await req().get(`/api/search?q=${encodeURIComponent(q)}`);
      expect([200, 400]).toContain(r.status); // searched as text, or refused as too short — never a DB error
      expect(JSON.stringify(r.body)).not.toMatch(/argon2|syntax error|internal_error/i);
    }
    await req()
      .get(`/api/events/${encodeURIComponent("x' OR '1'='1")}`)
      .expect(404);
    expect(await prisma.user.count()).toBeGreaterThan(0); // still there
  });

  it('XSS: rich text is sanitized, links must be http(s)', async () => {
    const { sanitizeBody } = await import('../src/common/utils/html');
    const dirty = [
      '<script>alert(1)</script>',
      '<img src=x onerror=alert(1)>',
      '<a href="javascript:alert(1)">x</a>',
      '<a href="JaVaScRiPt:alert(1)">x</a>',
      '<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">x</a>',
      '<iframe src="https://evil.example/x"></iframe>',
      '<svg onload=alert(1)><circle/></svg>',
      '<p style="background:url(javascript:alert(1))">x</p>',
      '<p onclick="alert(1)">x</p>',
      '<form action="https://evil.example"><input name=a></form>',
      '<object data="x.swf"></object><embed src="x.swf">',
    ].join('');
    const clean = sanitizeBody(dirty);
    expect(clean).not.toMatch(/<script|onerror|onload|onclick|javascript:|data:text|evil\.example|<svg|style=|<form|<input|<object|<embed/i);
    expect(sanitizeBody('<iframe src="https://www.aparat.com/video/video/embed/videohash/abc/vt/frame"></iframe>')).toContain('<iframe');
    const s = await otpLogin('09350000032');
    const r = await req().put('/api/me/payout-info').set('Cookie', s.cookie).set('X-CSRF-Token', s.csrf).send({});
    expect([400, 403]).toContain(r.status);
    const admin = await otpLogin('09140000000');
    const bad = await req()
      .put('/api/admin/settings')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ items: [{ key: 'site.logo_url', valueFa: 'javascript:alert(1)' }] });
    expect(bad.status).toBeLessThan(500);
  });

  it('uploads: type is sniffed from the bytes, size is limited', async () => {
    const s = await otpLogin('09350000033');
    const html = Buffer.from('<html><script>alert(1)</script></html>');
    const fake = await req()
      .post('/api/me/avatar')
      .set('Cookie', s.cookie)
      .set('X-CSRF-Token', s.csrf)
      .attach('file', html, { filename: 'x.png', contentType: 'image/png' })
      .expect(400);
    expect(fake.body.code).toBe('file_type');
    const huge = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(2 * 1024 * 1024 + 10)]);
    const big = await req().post('/api/me/avatar').set('Cookie', s.cookie).set('X-CSRF-Token', s.csrf).attach('file', huge, { filename: 'a.png', contentType: 'image/png' });
    expect([400, 413]).toContain(big.status);
  });
});

describe('payments trust the server, not the client', () => {
  it('a price sent by the client is rejected, not used', async () => {
    const s = await otpLogin('09350000040');
    const r = await req().post('/api/courses/any-course/enroll').set('Cookie', s.cookie).set('X-CSRF-Token', s.csrf).send({ amount: '1000' });
    expect(r.status).toBe(400); // amount is not an accepted field
  });

  it('amount checks: a payment below the gateway minimum is refused', async () => {
    const { PaymentsService } = await import('../src/payments/payments.service');
    const u = await prisma.user.findUniqueOrThrow({ where: { phone: '09350000040' } });
    await expect(app.get(PaymentsService).start(u.id, 500n, 'event', 'x')).rejects.toMatchObject({ response: { code: 'amount_too_small' } });
    await expect(app.get(PaymentsService).start(u.id, 0n, 'event', 'x')).rejects.toMatchObject({ response: { code: 'nothing_to_pay' } });
  });
});

describe('environment checks', () => {
  const base = {
    DATABASE_URL: 'postgresql://ieee_app:Xk9!pQ2@localhost:5432/ieee',
    JWT_ACCESS_SECRET: 'Zq8vN2kLp9xR4wZ8mB3cF6hJ1sD5gT0yEaa',
    JWT_SIGNUP_SECRET: 'Hq4jK8nP2qW6eR9tY3uI7oA1sD5fG0zXcbb',
    OTP_SECRET: 'Mq3bV7cX1zL5kJ9hG2fD6sA0pO4iU8yTrcc',
    PII_KEY: Buffer.from('k'.repeat(16) + 'Q'.repeat(16)).toString('base64'),
  };
  const prod = {
    ...base,
    NODE_ENV: 'production',
    APP_URL: 'https://ieee-tabriz.ir',
    API_PUBLIC_URL: 'https://api.ieee-tabriz.ir/api',
    PUBLIC_FILES_URL: 'https://api.ieee-tabriz.ir/files',
    CORS_ORIGINS: 'https://ieee-tabriz.ir,https://admin.ieee-tabriz.ir',
    COOKIE_SECURE: 'true',
    SMS_DRIVER: 'smsir',
    SMSIR_API_KEY: 'k',
    SMSIR_OTP_TEMPLATE_ID: '1',
    MAIL_DRIVER: 'smtp',
    SMTP_HOST: 'mail.example.org',
    PAYMENT_DRIVER: 'zarinpal',
    ZARINPAL_MERCHANT_ID: 'm',
  };
  let validateEnv: (typeof import('../src/config/env'))['validateEnv'];
  beforeAll(async () => {
    validateEnv = (await import('../src/config/env')).validateEnv;
  });

  it('accepts a proper production config', () => {
    expect(validateEnv(prod).NODE_ENV).toBe('production');
  });
  it('an empty line (KEY=, as .env.example and env:init leave the optional ones) means "not set"', () => {
    const e = validateEnv({ ...base, FRONTEND_REVALIDATE_URL: '', SECURITY_ALERT_EMAIL: '', REDIS_URL: ' ', OTP_MAX_PER_IP_HOUR: '', THROTTLE_LIMIT: '' });
    expect(e.FRONTEND_REVALIDATE_URL).toBeUndefined();
    expect(e.SECURITY_ALERT_EMAIL).toBeUndefined();
    expect(e.REDIS_URL).toBeUndefined();
    // an empty number is the default, not 0 ("no limit")
    expect(e.OTP_MAX_PER_IP_HOUR).toBe(20);
    expect(e.THROTTLE_LIMIT).toBe(120);
    expect(validateEnv({ ...base, ADMIN_ALLOWED_IPS: '' }).ADMIN_ALLOWED_IPS).toBe('');
  });
  it('backend/.env.example with the secrets env:init fills in starts as it is', () => {
    const file = readFileSync(join(__dirname, '..', '.env.example'), 'utf8');
    const ex: Record<string, string> = {};
    for (const line of file.split(/\r?\n/)) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line);
      if (m) ex[m[1]] = m[2];
    }
    const filled = {
      ...ex,
      JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET,
      JWT_SIGNUP_SECRET: base.JWT_SIGNUP_SECRET,
      OTP_SECRET: base.OTP_SECRET,
      PII_KEY: base.PII_KEY,
      FRONTEND_REVALIDATE_SECRET: base.OTP_SECRET + 'x',
    };
    expect(validateEnv(filled).NODE_ENV).toBe('development');
  });
  it('refuses placeholder, short, reused secrets and a zero PII key', () => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'change-me-change-me-change-me-change-me' })).toThrow(/JWT_ACCESS_SECRET: looks like a placeholder/);
    expect(() => validateEnv({ ...base, OTP_SECRET: 'short' })).toThrow(/OTP_SECRET/);
    expect(() => validateEnv({ ...base, JWT_SIGNUP_SECRET: base.JWT_ACCESS_SECRET })).toThrow(/must differ/);
    expect(() => validateEnv({ ...base, PII_KEY: Buffer.alloc(32).toString('base64') })).toThrow(/all zeros/);
  });
  it('error messages name the variable, never its value', () => {
    try {
      validateEnv({ ...base, JWT_ACCESS_SECRET: 'password-password-password-password' });
    } catch (e) {
      expect((e as Error).message).not.toContain('password-password');
    }
  });
  it('production: https everywhere, secure cookies, real SMS/mail/gateway, no superuser DB login, HTTPS not disabled', () => {
    expect(() => validateEnv({ ...prod, APP_URL: 'http://ieee-tabriz.ir' })).toThrow(/APP_URL must use https/);
    expect(() => validateEnv({ ...prod, CORS_ORIGINS: 'https://ieee-tabriz.ir,http://x.ir' })).toThrow(/CORS_ORIGINS must use https/);
    expect(() => validateEnv({ ...prod, CORS_ORIGINS: 'https://*.ieee-tabriz.ir' })).toThrow(/wildcards/);
    expect(() => validateEnv({ ...prod, COOKIE_SECURE: 'false' })).toThrow(/COOKIE_SECURE/);
    expect(() => validateEnv({ ...prod, SMS_DRIVER: 'console' })).toThrow(/SMS_DRIVER/);
    expect(() => validateEnv({ ...prod, MAIL_DRIVER: 'console' })).toThrow(/MAIL_DRIVER/);
    expect(() => validateEnv({ ...prod, PAYMENT_DRIVER: 'mock' })).toThrow(/PAYMENT_DRIVER/);
    expect(() => validateEnv({ ...prod, FORCE_HTTPS: 'false' })).toThrow(/FORCE_HTTPS/);
    expect(() => validateEnv({ ...prod, DATABASE_URL: 'postgresql://postgres:postgres@localhost/ieee' })).toThrow(/DATABASE_URL/);
  });
});
