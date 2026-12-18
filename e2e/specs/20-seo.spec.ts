import { expect, test, type APIRequestContext } from '@playwright/test';
import { SUPER_ADMIN } from '../support/env';
import { BASE } from '../support/env';
import { sql } from '../support/db';
import { LA as L, revalidate, session } from '../support/helpers';

/**
 * What search engines and AI assistants read: robots.txt (AI crawlers named), the sitemap, /llms.txt, the news feed,
 * icons and manifest, and the structured data of each kind of page (valid JSON, the right types, breadcrumbs).
 */
type Ld = Record<string, any>;

async function page(request: APIRequestContext, path: string) {
  const r = await request.get(BASE + path);
  expect(r.status(), path).toBe(200);
  return r.text();
}
/** Every JSON-LD block of a page, parsed (a block that isn't valid JSON fails the test). */
function ld(html: string): Ld[] {
  const out: Ld[] = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    const v = JSON.parse(m[1]);
    out.push(...(Array.isArray(v) ? v : [v]));
  }
  return out;
}
const ofType = (items: Ld[], type: string) => items.find((x) => x['@type'] === type);
const slugOf = (table: string, where: string) => sql(`select slug from ${table} where ${where} order by id limit 1`);

test('robots.txt names the AI crawlers, keeps private pages out, and points at the sitemap', async ({ request }) => {
  const txt = await page(request, '/robots.txt');
  for (const bot of ['GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) expect(txt).toContain(`User-Agent: ${bot}`);
  expect(txt.match(/Disallow: \/admin/g)?.length).toBe(2); // in both groups
  expect(txt).toContain('Sitemap: ');
});

test('sitemap, news feed, llms.txt, manifest and icons', async ({ request }) => {
  const sitemap = await page(request, '/sitemap.xml');
  expect(sitemap).toContain('/courses/');
  expect(sitemap).toContain('/events/');

  const feed = await page(request, '/news/feed.xml');
  expect(feed).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<rss version="2.0"/);
  expect(feed).toContain('<atom:link');
  expect((feed.match(/<item>/g) ?? []).length).toBeGreaterThan(0);
  expect(feed).not.toMatch(/<title>[^<]*&(?!amp;|lt;|gt;|quot;)/); // escaped

  await sql(`insert into site_settings (setting_key, value_fa) values ('site.advisor', 'دکتر نمونهٔ آزمایشی') on conflict (setting_key) do update set value_fa = excluded.value_fa`);
  await revalidate('site');
  const llms = await page(request, '/llms.txt');
  expect(llms.startsWith('# IEEE دانشگاه تبریز\n\n> ')).toBe(true);
  expect(llms).toContain('## بخش‌های سایت');
  expect(llms).toContain('- استاد مشاور: دکتر نمونهٔ آزمایشی');
  expect(llms).toMatch(/- \[[^\]]+\]\(http[^)]+\/courses\/[^)]+\)/);

  const manifest = JSON.parse(await page(request, '/manifest.webmanifest'));
  expect(manifest).toMatchObject({ lang: 'fa', dir: 'rtl', display: 'standalone' });
  for (const icon of manifest.icons) expect((await request.get(BASE + icon.src)).headers()['content-type']).toBe('image/png');
  for (const path of ['/apple-touch-icon.png', '/brand/logo.png', '/favicon-48.png']) expect((await request.get(BASE + path)).status(), path).toBe(200);

  const home = await page(request, '/');
  expect(home).toContain('rel="manifest"');
  expect(home).toContain('rel="apple-touch-icon"');
  expect(home).toMatch(/<link rel="alternate" type="application\/rss\+xml"[^>]*href="\/news\/feed.xml"/);
  expect(await page(request, '/courses')).toContain('type="application/rss+xml"'); // pages with their own canonical too
});

test('structured data: organization and site search on home, breadcrumbs and the right type on each page', async ({ request }) => {
  const home = ld(await page(request, '/'));
  const org = ofType(home, 'Organization')!;
  expect(org.logo.url).toMatch(/\/brand\/logo\.png$/); // raster: Google doesn't take SVG
  expect(org.parentOrganization.map((p: Ld) => p.name)).toEqual(['IEEE', 'دانشگاه تبریز']);
  expect(org.address.addressCountry).toBe('IR');
  expect(org.employee).toMatchObject({ name: 'دکتر نمونهٔ آزمایشی', jobTitle: 'استاد مشاور' });
  expect(ofType(home, 'WebSite')!.potentialAction.target.urlTemplate).toMatch(/\/search\?q=\{search_term_string\}$/);

  const about = await page(request, '/about');
  expect(ofType(ld(about), 'AboutPage')!.mainEntity['@type']).toBe('Organization');
  expect(about).toContain('دکتر نمونهٔ آزمایشی');

  const course = await slugOf('courses', "status = 'published'");
  const event = await slugOf('events', "status = 'published'");
  const post = await slugOf('posts', "status = 'published'");
  for (const [path, type] of [
    [`/courses/${encodeURIComponent(course)}`, 'Course'],
    [`/events/${encodeURIComponent(event)}`, 'Event'],
    [`/news/${encodeURIComponent(post)}`, /^(NewsArticle|BlogPosting)$/],
    ['/courses', null],
  ] as const) {
    const items = ld(await page(request, path));
    if (type)
      expect(
        items.some((x) => (typeof type === 'string' ? x['@type'] === type : type.test(x['@type']))),
        `${path}: ${type}`,
      ).toBe(true);
    const crumbs = ofType(items, 'BreadcrumbList')!;
    expect(crumbs, `${path}: breadcrumbs`).toBeTruthy();
    expect(crumbs.itemListElement[0]).toMatchObject({ position: 1, name: 'خانه' });
    expect(crumbs.itemListElement.at(-1).item).toBeUndefined(); // the page itself
  }
  await sql(`delete from site_settings where setting_key = 'site.advisor'`);
  await revalidate('site');
});

test('a question added in the panel shows at the bottom of /courses, open in place, with FAQPage data', async ({ browser, request }) => {
  const { ctx, pg } = await session(browser, SUPER_ADMIN);
  await pg.goto('/admin/site?tab=faqs');
  await pg.getByRole('button', { name: 'سؤال جدید' }).click();
  const dlg = pg.getByRole('dialog');
  await L(dlg, 'صفحه').selectOption({ label: 'دوره‌ها' });
  await L(dlg, 'سؤال').fill('ویدیوهای دوره دانلود می‌شن؟');
  await L(dlg, 'جواب').fill('نه، فقط روی سایت و با حساب خودت پخش می‌شن.\n\nبرای دیدن آفلاین راهی نداریم.');
  await dlg.getByRole('button', { name: 'ذخیره' }).click();
  await expect(pg.getByText('سؤال اضافه شد')).toBeVisible();

  await expect.poll(async () => (await request.get(BASE + '/courses')).text(), { timeout: 20_000 }).toContain('ویدیوهای دوره دانلود می‌شن؟');
  const faq = ofType(ld(await page(request, '/courses')), 'FAQPage')!;
  expect(faq.mainEntity).toContainEqual({
    '@type': 'Question',
    name: 'ویدیوهای دوره دانلود می‌شن؟',
    acceptedAnswer: { '@type': 'Answer', text: 'نه، فقط روی سایت و با حساب خودت پخش می‌شن.\n\nبرای دیدن آفلاین راهی نداریم.' },
  });
  // not on a filtered list (it isn't the page search engines index)
  expect(await page(request, '/courses?level=beginner')).not.toContain('FAQPage');

  const site = await ctx.newPage();
  await site.goto('/courses');
  const q = site.getByText('ویدیوهای دوره دانلود می‌شن؟');
  await q.click();
  await expect(site.getByText('برای دیدن آفلاین راهی نداریم.')).toBeVisible();
  await sql(`delete from faqs where question_fa = 'ویدیوهای دوره دانلود می‌شن؟'`);
  await revalidate('faqs');
  await ctx.close();
});

test("an instructor's name on a course leads to their page: courses, talks and Person data", async ({ browser, request }) => {
  const slug = await slugOf('courses', "status = 'published' and exists (select 1 from course_instructors ci where ci.course_id = courses.id)");
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  await pg.goto(`/courses/${encodeURIComponent(slug)}`);
  const teachers = pg.locator('section', { has: pg.getByRole('heading', { name: /^مدرس/ }) });
  const name = (await teachers.getByRole('link').first().innerText()).trim();
  await teachers.getByRole('link').first().click();
  await expect(pg).toHaveURL(/\/speakers\/\d+$/);
  await expect(pg.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(
    pg
      .locator('section', { has: pg.getByRole('heading', { name: 'دوره‌ها' }) })
      .getByRole('link')
      .first(),
  ).toBeVisible();

  const items = ld(await page(request, new URL(pg.url()).pathname));
  const profile = ofType(items, 'ProfilePage')!;
  expect(profile.mainEntity).toMatchObject({ '@type': 'Person', name });
  expect(ofType(items, 'BreadcrumbList')).toBeTruthy();
  expect(await page(request, '/sitemap.xml')).toContain(new URL(pg.url()).pathname);
  expect((await request.get(BASE + '/speakers/999999999')).status()).toBe(404);
  await ctx.close();
});
