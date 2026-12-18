import { type INestApplication } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp } from './helpers';

/** Arabic ي / ى / ك are stored as Persian ی / ک: in the API, in search, and (migration 23) in what was already stored. */
let app: INestApplication;
let prisma: PrismaService;
let admin: ReturnType<typeof request.agent>;

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
});
afterAll(() => app.close());

describe('Persian letters', () => {
  it('a post written with Arabic letters is stored, slugged and found with Persian ones; so is its body', async () => {
    const p = (
      await admin
        .post('/api/admin/posts')
        .send({ postType: 'news', titleFa: 'يادگيري ماشين براي كودكان', summaryFa: 'خلاصهٔ كوتاه', bodyFa: '<p>متن يك خبر</p>', status: 'published' })
        .expect(201)
    ).body;
    expect(p.titleFa).toBe('یادگیری ماشین برای کودکان');
    expect(p.slug).toBe('یادگیری-ماشین-برای-کودکان');
    const row = await prisma.post.findUniqueOrThrow({ where: { id: BigInt(p.id) }, select: { summaryFa: true, bodyFa: true } });
    expect(row).toEqual({ summaryFa: 'خلاصهٔ کوتاه', bodyFa: '<p>متن یک خبر</p>' });
    // whichever letters the visitor types
    for (const q of ['يادگيري', 'یادگیری']) {
      const r = await request(app.getHttpServer())
        .get(`/api/search?q=${encodeURIComponent(q)}`)
        .expect(200);
      expect(r.body.posts.map((x: { slug: string }) => x.slug)).toContain(p.slug);
    }
    const list = await admin.get(`/api/admin/posts?q=${encodeURIComponent('كودكان')}`).expect(200);
    expect(list.body.items.map((x: { id: string }) => x.id)).toContain(p.id);
  });

  it('migration 23 converts stored text, skips the logs, and leaves a unique column with both spellings alone', async () => {
    const u = await prisma.user.findFirstOrThrow({ where: { phone: '09140000000' } });
    const provA = await prisma.province.create({ data: { nameFa: 'استان آزمايشي' } });
    const provB = await prisma.province.create({ data: { nameFa: 'استان آزمایشی' } }); // both spellings, in a unique column
    const cat = await prisma.postCategory.create({ data: { slug: `c-${Date.now()}`, nameFa: 'دسته‌ي آزمايشي', postType: 'news' } });
    const log = await prisma.auditLog.create({ data: { actorId: u.id, action: 'test.persian', entityType: 'x', details: { note: 'يك' } } });
    const sql = readFileSync(join(__dirname, '../prisma/migrations/23_persian_letters/migration.sql'), 'utf8');
    await prisma.$executeRawUnsafe(sql);
    expect((await prisma.postCategory.findUniqueOrThrow({ where: { id: cat.id } })).nameFa).toBe('دسته‌ی آزمایشی');
    expect((await prisma.province.findUniqueOrThrow({ where: { id: provA.id } })).nameFa).toBe('استان آزمايشي'); // skipped, not failed
    expect((await prisma.province.findUniqueOrThrow({ where: { id: provB.id } })).nameFa).toBe('استان آزمایشی');
    expect((await prisma.auditLog.findUniqueOrThrow({ where: { id: log.id } })).details).toEqual({ note: 'يك' });
  });
});
