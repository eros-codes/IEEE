/**
 * Architecture and operations guarantees:
 *  - every foreign key column has an index (migration 7)
 *  - with Redis, a role change reaches every API instance at once (RBAC cache invalidation over pub/sub)
 *  - every request has an id (X-Request-Id), carried by its log lines; health checks for live / ready
 */
import { type INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { AppLogger } from '../src/common/app-logger';
import { requestContext } from '../src/common/request-context';
import { makeApp, wait } from './helpers';
import { PrismaService } from '../src/prisma/prisma.service';
import { RbacService } from '../src/rbac/rbac.service';

let app: INestApplication;
let prisma: PrismaService;
beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
});
afterAll(() => app?.close());

it('every single-column foreign key is indexed', async () => {
  const rows = await prisma.$queryRaw<{ fk: string }[]>`
    SELECT c.conrelid::regclass::text || '.' || a.attname AS fk
    FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND array_length(c.conkey, 1) = 1
      AND NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid AND i.indkey[0] = c.conkey[1])`;
  expect(rows.map((r) => r.fk)).toEqual([]);
});

(process.env.REDIS_URL ? describe : describe.skip)('RBAC cache across instances (Redis)', () => {
  let other: INestApplication;
  beforeAll(async () => {
    other = await makeApp();
  });
  afterAll(() => other?.close());

  it('a role removed on one instance stops working on the other immediately', async () => {
    const user = await prisma.user.create({ data: { phone: '09391110001', firstNameFa: 'دو', lastNameFa: 'نمونه', email: 'two-instances@test.local' } });
    const role = await prisma.role.findUniqueOrThrow({ where: { roleKey: 'content_editor' } });
    await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
    const a = app.get(RbacService);
    const b = other.get(RbacService);
    a.invalidate(user.id);
    await wait(100);
    expect((await b.access(user.id)).roles).toContain('content_editor'); // cached on B now
    await prisma.userRole.deleteMany({ where: { userId: user.id } });
    a.invalidate(user.id); // the change was made "on A"
    let roles: string[] = ['content_editor'];
    for (let i = 0; i < 20 && roles.length; i++) {
      await wait(50);
      roles = (await b.access(user.id)).roles;
    }
    expect(roles).toEqual([]);
  });
});

describe('request ids and health checks', () => {
  const http = () => request(app.getHttpServer());

  it('gives every response an X-Request-Id, keeps a sane one from the proxy, replaces a bad one', async () => {
    const a = await http().get('/api/health/live').expect(200);
    expect(a.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    const b = await http().get('/api/health/live').set('X-Request-Id', 'nginx-0123456789abcdef').expect(200);
    expect(b.headers['x-request-id']).toBe('nginx-0123456789abcdef');
    const c = await http().get('/api/health/live').set('X-Request-Id', 'bad id <script>').expect(200);
    expect(c.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('live has no dependencies; ready (and the old /health) report the database and Redis', async () => {
    expect((await http().get('/api/health/live').expect(200)).body).toEqual({ ok: true });
    const r = (await http().get('/api/health/ready').expect(200)).body;
    expect(r.checks).toEqual({ database: 'up', redis: process.env.REDIS_URL ? 'up' : 'not_used' });
    expect((await http().get('/api/health').expect(200)).body.checks.database).toBe('up');
  });

  it('the access log has one line per request, without the query string, and the request id', async () => {
    const logged = await makeApp({ ACCESS_LOG: true });
    const lines: string[] = [];
    const spy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(function (this: Logger, m: unknown) {
      lines.push(String(m));
    });
    try {
      const r = await request(logged.getHttpServer()).get('/api/no-such-route?phone=09120000000').expect(404);
      await wait(50);
      const line = lines.find((l) => l.startsWith('GET /api/no-such-route'));
      expect(line).toMatch(/^GET \/api\/no-such-route 404 \d+ms$/);
      expect(lines.join('\n')).not.toContain('09120000000');
      expect(r.headers['x-request-id']).toBeTruthy();
    } finally {
      spy.mockRestore();
      await logged.close();
    }
  });
});

it('LOG_FORMAT=json: one JSON object per line, with the request id', () => {
  const out: string[] = [];
  const spy = jest.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => {
    out.push(String(chunk));
    return true;
  });
  try {
    const logger = new AppLogger({ json: true, levels: ['log'] });
    const req = { header: () => 'nginx-req-0123456789' } as never;
    const res = { setHeader: () => undefined } as never;
    requestContext(req, res, () => logger.log('payment verified', 'Payments'));
    logger.log('no request here', 'Boot');
  } finally {
    spy.mockRestore();
  }
  const [a, b] = out.map((l) => JSON.parse(l) as Record<string, unknown>);
  expect(a).toMatchObject({ level: 'log', context: 'Payments', message: 'payment verified', requestId: 'nginx-req-0123456789' });
  expect(b.requestId).toBeUndefined();
  expect(out.every((l) => l.endsWith('\n') && !l.slice(0, -1).includes('\n'))).toBe(true);
});
