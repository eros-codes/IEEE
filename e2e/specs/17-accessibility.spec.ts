import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { SUPER_ADMIN } from '../support/env';
import { BASE, guest, session, takeErrors } from '../support/helpers';

/**
 * Accessibility: every main page, public and in the panels, light and dark, checked with axe-core (WCAG 2.1 AA and
 * best practices: names, contrast, landmarks, headings…), plus the keyboard basics. A new page goes into the lists.
 */
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const INSTRUCTOR = '09351112255';

interface Violation {
  id: string;
  impact: string | null;
  nodes: string[];
}

async function violations(page: Page): Promise<Violation[]> {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (d: Document, o: object) => Promise<{ violations: any[] }> } }).axe;
    const r = await axe.run(document, { resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map((n: any) => `${n.target.join(' ')} — ${n.failureSummary}`) }));
  });
}

/** Visits each path and collects what axe finds, keyed by path (empty when every page is clean). */
async function audit(page: Page, paths: string[], tag: string) {
  const found: Record<string, Violation[]> = {};
  for (const path of paths) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    const v = await violations(page);
    if (v.length) found[`${tag} ${path}`] = v;
  }
  return found;
}

/** The first item of a public list (its slug), so the detail pages are checked with real content. */
async function first(page: Page, api: string) {
  return page.evaluate(async (api) => {
    const r = await fetch(api);
    const j = await r.json();
    return ((j.items ?? j)[0]?.slug as string | undefined) ?? '';
  }, api);
}

test('public pages: no axe violations, light and dark', async ({ browser }) => {
  const { ctx, pg } = await guest(browser);
  await pg.goto(BASE + '/');
  const slugs = {
    event: await first(pg, '/api/events?when=past'),
    course: await first(pg, '/api/courses'),
    post: await first(pg, '/api/posts'),
    album: await first(pg, '/api/gallery/albums'),
    election: await first(pg, '/api/elections'),
    pub: await first(pg, '/api/publications'),
  };
  await ctx.close();
  const paths = [
    '/',
    '/about',
    '/events',
    `/events/${slugs.event}`,
    '/courses',
    `/courses/${slugs.course}`,
    '/news',
    `/news/${slugs.post}`,
    '/gallery',
    `/gallery/${slugs.album}`,
    '/publications',
    `/publications/${slugs.pub}`,
    '/elections',
    `/elections/${slugs.election}`,
    '/achievements',
    '/certificates',
    '/contact',
    '/partnership',
    '/terms',
    '/privacy',
    '/refunds',
    '/cookies',
    '/search?q=ieee',
    '/login',
    '/signup',
    '/en',
    '/en/news/ieee-day-2026-report',
    '/en/events/kicad-pcb-workshop',
    '/en/about',
    '/en/partnership',
    '/en/gallery/ieee-day-2026',
    '/en/cookies',
    '/no-such-page',
    '/events/no-such-event', // notFound() inside the site's frame: one header, one <main>
  ];
  const found: Record<string, Violation[]> = {};
  for (const colorScheme of ['light', 'dark'] as const) {
    const g = await guest(browser, { colorScheme });
    Object.assign(found, await audit(g.pg, paths, colorScheme));
    await g.ctx.close();
  }
  expect(found).toEqual({});
  takeErrors(); // the 404 pages log their 404 answers
});

test('panels: account, admin and instructor pages have no axe violations', async ({ browser }) => {
  const admin = await session(browser, SUPER_ADMIN);
  const found = await audit(
    admin.pg,
    [
      '/account',
      '/account/profile',
      '/account/membership',
      '/account/articles',
      '/admin',
      '/admin/events',
      '/admin/courses',
      '/admin/members',
      '/admin/users',
      '/admin/payments',
      '/admin/elections',
      '/admin/articles',
      '/admin/certificates',
      '/admin/settings',
    ],
    'admin',
  );
  await admin.ctx.close();
  const teacher = await session(browser, INSTRUCTOR, { colorScheme: 'dark' });
  Object.assign(found, await audit(teacher.pg, ['/teach', '/teach/courses', '/teach/students', '/teach/earnings', '/teach/exam'], 'instructor (dark)'));
  await teacher.ctx.close();
  expect(found).toEqual({});
  expect(takeErrors()).toEqual([]);
});

test('keyboard: the first Tab offers a skip link to the main content, which then has the focus', async ({ browser }) => {
  for (const [path, label] of [
    ['/', 'رفتن به محتوای اصلی'],
    ['/en', 'Skip to content'],
  ]) {
    const { ctx, pg } = await guest(browser);
    await pg.goto(BASE + path);
    await pg.keyboard.press('Tab');
    await expect(pg.locator(':focus')).toHaveText(label);
    await pg.keyboard.press('Enter');
    await expect(pg).toHaveURL(/#main$/);
    await ctx.close();
  }
  const admin = await session(browser, SUPER_ADMIN);
  await admin.pg.goto(BASE + '/admin');
  // the panel is drawn in the browser: once its frame is there
  await expect(admin.pg.locator('main#main')).toHaveCount(1);
  await admin.pg.keyboard.press('Tab');
  await expect(admin.pg.locator(':focus')).toHaveText('رفتن به محتوای اصلی');
  await admin.ctx.close();
  expect(takeErrors()).toEqual([]);
});
