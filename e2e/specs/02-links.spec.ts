import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { courseId } from '../support/db';
import { BASE, guest, session } from '../support/helpers';

/** Every internal link found on these pages answers 200 (or a redirect), nothing leads to a 404 or a 500. */
async function collect(pg: Page, pages: string[], selector: string) {
  const hrefs = new Set<string>();
  for (const u of pages) {
    await pg.goto(u);
    await pg.waitForLoadState('networkidle');
    for (const h of await pg.$$eval(selector, (els) => els.map((e) => e.getAttribute('href') ?? ''))) {
      if (h.startsWith('/') && !h.startsWith('//') && !h.startsWith('/api/')) hrefs.add(h.split('#')[0] || '/');
    }
  }
  return [...hrefs].sort();
}
async function broken(req: APIRequestContext, hrefs: string[]) {
  const bad: string[] = [];
  for (const h of hrefs) {
    const r = await req.get(BASE + h, { maxRedirects: 0 });
    if (![200, 307, 308].includes(r.status())) bad.push(`${h} → ${r.status()}`);
  }
  return bad;
}

test('public pages: no broken internal links', async ({ browser }) => {
  const { ctx, pg } = await guest(browser);
  const pages = [
    '/',
    '/en',
    '/about',
    '/events',
    '/courses',
    '/news',
    '/publications',
    '/elections',
    '/gallery',
    '/achievements',
    '/partnership',
    '/contact',
    '/terms',
    '/privacy',
    '/refunds',
    '/cookies',
    '/search?q=IEEE',
    '/login',
    '/signup',
    '/certificates',
    '/news/ieee-day-2026-report',
    '/publications/voltage/voltage-12',
    '/publications/jaryan/jaryan-7',
    '/elections/council-6',
    '/gallery/ieee-day-2026',
    '/courses/python-for-electrical-engineers',
    '/en/news',
    '/en/news/ieee-day-2026-report',
    '/en/events',
    '/en/events/kicad-pcb-workshop',
    '/en/about',
    '/en/partnership',
    '/en/achievements',
    '/en/gallery',
    '/en/gallery/ieee-day-2026',
    '/en/certificates',
    '/en/privacy',
    '/en/terms',
    '/en/refunds',
    '/en/cookies',
  ];
  const hrefs = await collect(pg, pages, 'a[href]');
  expect(hrefs.length).toBeGreaterThan(50);
  expect(await broken(ctx.request, hrefs)).toEqual([]);
  await ctx.close();
});

test('instructor panel: no broken links', async ({ browser }) => {
  const { ctx, pg } = await session(browser, '09351112255');
  const c = await courseId('python-for-electrical-engineers');
  const hrefs = await collect(
    pg,
    ['/teach', '/teach/courses', `/teach/courses/${c}`, `/teach/students?course=${c}`, `/teach/exam?course=${c}`, '/teach/earnings', '/teach/profile', '/account'],
    'main a[href], aside a[href]',
  );
  expect(hrefs.length).toBeGreaterThan(5);
  expect(await broken(ctx.request, hrefs)).toEqual([]);
  await ctx.close();
});
