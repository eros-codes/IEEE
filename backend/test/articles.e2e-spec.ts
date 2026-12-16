import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { login, makeApp, smsTo } from './helpers';

/**
 * Articles for the publication: any signed-in user sends a PDF or a Word file (.docx; macros refused). The file is
 * private (the author and the reviewers). Reviewers move it along and the author gets an SMS each time; a revision
 * lets the author send a new version; an accepted article is placed in an issue and listed on that issue's page.
 */
let app: INestApplication;
let prisma: PrismaService;
type Agent = ReturnType<typeof request.agent>;
let admin: Agent, author: Agent, other: Agent, editor: Agent;
const http = () => request(app.getHttpServer());
const pdf = Buffer.from('%PDF-1.7\nan article');
/** what Word saves: a zip with these parts (names are stored uncompressed) */
const zip = (...names: string[]) => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), ...names.map((n) => Buffer.from(`\0\0\0${n}\0\0<xml/>`, 'latin1'))]);
const docx = zip('[Content_Types].xml', '_rels/.rels', 'word/document.xml');
const docm = zip('[Content_Types].xml', 'word/document.xml', 'word/vbaProject.bin');
const abstract = 'این مقاله مروری است بر سامانه‌های پیشنهاددهنده و روش‌های پالایش مشارکتی و محتوایی در آن‌ها.';
const path = (url: string) => new URL(url).pathname;
let fileUrl: string;
let id: string;

beforeAll(async () => {
  app = await makeApp();
  prisma = app.get(PrismaService);
  admin = await login(app, '09140000000');
  author = await login(app, '09190000041', { firstNameFa: 'رضا', email: 'ar-author@test.local' });
  other = await login(app, '09190000042', { email: 'ar-other@test.local' });
  editor = await login(app, '09190000043', { email: 'ar-editor@test.local' });
  // the publication's editors: content_editor has articles.review
  await admin
    .post(`/api/admin/users/${(await editor.get('/api/auth/me')).body.id}/roles`)
    .send({ roleKey: 'content_editor' })
    .expect(201);
});
afterAll(() => app.close());

describe('sending an article', () => {
  it('PDF or .docx; a Word file with macros, or anything else, is refused', async () => {
    await author.post('/api/me/uploads/article').attach('file', docm, 'a.docx').expect(400);
    await author.post('/api/me/uploads/article').attach('file', zip('a.txt'), 'a.docx').expect(400);
    await author.post('/api/me/uploads/article').attach('file', Buffer.from('\xd0\xcf\x11\xe0 old word', 'latin1'), 'a.doc').expect(400);
    const w = await author.post('/api/me/uploads/article').attach('file', docx, 'مقاله.docx').expect(201);
    expect(w.body.url).toMatch(/\/articles\/\d+\/\d{4}\/\d{2}\/[\w-]{16}\.docx$/);
    fileUrl = (await author.post('/api/me/uploads/article').attach('file', pdf, 'a.pdf').expect(201)).body.url;
  });

  it('a file must be the sender’s own upload', async () => {
    const body = { titleFa: 'سامانه‌های پیشنهاددهنده', authors: 'رضا رضایی', abstractFa: abstract, fileUrl, fileName: 'a.pdf' };
    await other.post('/api/me/articles').send(body).expect(400);
    await author
      .post('/api/me/articles')
      .send({ ...body, abstractFa: 'کوتاه' })
      .expect(400);
    const r = await author.post('/api/me/articles').send(body).expect(201);
    id = r.body.id;
    expect(r.body).toMatchObject({ status: 'received', fileSize: pdf.length });
    await author.post('/api/me/articles').send(body).expect(409); // same file twice
    expect((await admin.get('/api/admin/badges')).body.articles).toBe(1);
  });

  it('the file: the author and the reviewers; nobody else (404)', async () => {
    await author.get(path(fileUrl)).expect(200);
    await editor.get(path(fileUrl)).expect(200);
    await other.get(path(fileUrl)).expect(404);
    const w = await author.post('/api/me/uploads/article').attach('file', docx, 'v.docx').expect(201);
    const r = await author.get(path(w.body.url)).expect(200);
    expect(r.headers['content-disposition']).toMatch(/^attachment/);
  });
});

describe('reviewing', () => {
  it('only reviewers; revision and rejection need a note for the author; the author is texted', async () => {
    await other.get('/api/admin/articles').expect(403);
    expect((await editor.get('/api/admin/articles?status=received')).body.items).toHaveLength(1);
    await editor.post(`/api/admin/articles/${id}/status`).send({ status: 'revision' }).expect(400);
    await editor.post(`/api/admin/articles/${id}/status`).send({ status: 'reviewing' }).expect(201);
    expect(await smsTo(app, '09190000041')).toContain('در حال داوری');
    // locked while it's being reviewed
    const body = { titleFa: 'سامانه‌های پیشنهاددهنده', authors: 'رضا رضایی', abstractFa: abstract, fileUrl, fileName: 'a.pdf' };
    await author.put(`/api/me/articles/${id}`).send(body).expect(409);
    await editor.post(`/api/admin/articles/${id}/status`).send({ status: 'revision', note: 'منابع را اضافه کنید' }).expect(201);
    expect(await smsTo(app, '09190000041')).toContain('نیازمند اصلاح');
    expect((await author.get('/api/me/articles')).body[0]).toMatchObject({ status: 'revision', editorNote: 'منابع را اضافه کنید' });
  });

  it('a new version goes back to the editors', async () => {
    const v2 = (await author.post('/api/me/uploads/article').attach('file', docx, 'v2.docx').expect(201)).body.url;
    const r = await author
      .put(`/api/me/articles/${id}`)
      .send({ titleFa: 'سامانه‌های پیشنهاددهنده (ویرایش دوم)', authors: 'رضا رضایی', abstractFa: abstract, fileUrl: v2, fileName: 'v2.docx' })
      .expect(200);
    expect(r.body).toMatchObject({ status: 'received', fileName: 'v2.docx' });
  });

  it('accepted, then placed in an issue: listed on the issue page', async () => {
    const iss = await prisma.publicationIssue.create({
      data: {
        publication: { create: { slug: 'ar-mag', pubType: 'magazine', nameFa: 'نشریه' } },
        issueNumber: 1,
        slug: 'ar-mag-1',
        titleFa: 'شمارهٔ یک',
        pdfUrl: 'https://example.com/a.pdf',
        status: 'published',
        publishedAt: new Date('2026-01-01'),
      },
    });
    await editor
      .put(`/api/admin/articles/${id}/issue`)
      .send({ issueId: String(iss.id) })
      .expect(400); // not accepted yet
    await editor.post(`/api/admin/articles/${id}/status`).send({ status: 'accepted' }).expect(201);
    expect(await smsTo(app, '09190000041')).toContain('پذیرفته شد');
    await editor
      .put(`/api/admin/articles/${id}/issue`)
      .send({ issueId: String(iss.id) })
      .expect(200);
    const page = (await http().get(`/api/issues/${iss.slug}`).expect(200)).body;
    expect(page.articles).toEqual([expect.objectContaining({ titleFa: 'سامانه‌های پیشنهاددهنده (ویرایش دوم)', authors: 'رضا رضایی' })]);
    expect((await author.get('/api/me/articles')).body[0].issue).toMatchObject({ slug: iss.slug });
    // taken back out of "accepted": leaves the issue
    await editor.post(`/api/admin/articles/${id}/status`).send({ status: 'reviewing' }).expect(201);
    expect((await http().get(`/api/issues/${iss.slug}`)).body.articles).toEqual([]);
  });

  it('at most three open at a time; withdrawing frees a place', async () => {
    const send = async (n: number) => {
      const url = (await other.post('/api/me/uploads/article').attach('file', pdf, 'a.pdf').expect(201)).body.url;
      return other.post('/api/me/articles').send({ titleFa: `مقالهٔ شمارهٔ ${n}`, authors: 'نویسنده', abstractFa: abstract, fileUrl: url, fileName: 'a.pdf' });
    };
    const first = (await send(1)).body.id;
    await send(2);
    await send(3);
    expect((await send(4)).status).toBe(409);
    await other.delete(`/api/me/articles/${first}`).expect(200);
    expect((await send(5)).status).toBe(201);
    expect((await other.get('/api/me/articles')).body).toHaveLength(3);
  });
});
