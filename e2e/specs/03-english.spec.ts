import { expect, test, type Page } from '@playwright/test';
import { BASE, guest, session, takeErrors } from '../support/helpers';

const langDir = (pg: Page) => pg.evaluate(() => [document.documentElement.lang, document.documentElement.dir]);

test('English landing: document, sections, certificate form', async ({ browser }) => {
  const { ctx, pg } = await guest(browser, { locale: 'en-US' });
  await pg.goto('/en');
  expect(await langDir(pg)).toEqual(['en', 'ltr']);
  await expect(pg).toHaveTitle('IEEE Student Branch, University of Tabriz');
  await expect(pg.getByRole('heading', { level: 1 })).toHaveText(/IEEE Student Branch\s*University of Tabriz/);
  expect(await pg.locator('link[rel=canonical]').getAttribute('href')).toMatch(/\/en$/);
  const langs = await pg.$$eval('link[rel=alternate][hreflang]', (els) => els.map((e) => (e as HTMLLinkElement).hreflang + '=' + new URL((e as HTMLLinkElement).href).pathname));
  expect(langs).toEqual(expect.arrayContaining(['fa=/', 'en=/en', 'x-default=/']));
  for (const h of ['Where to be this month', 'Become a member', 'Learn on your own schedule', "What's happening", 'The people behind the branch', 'Got a certificate?']) {
    await expect(pg.getByRole('heading', { name: new RegExp(h.replace(/[?']/g, '.')) })).toBeVisible();
  }
  const persian = (await pg.locator('main').innerText()).match(/.{0,20}[؀-ۿ]+.{0,20}/);
  expect(persian, 'no Persian inside the English main content').toBeNull();
  await expect(pg.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  const timer = pg.locator('[role=timer]').first();
  expect((await timer.locator('i').allInnerTexts())[0]).toBe('days');
  const [a, b] = [await timer.locator('span').nth(0).boundingBox(), await timer.locator('span').nth(1).boundingBox()];
  expect(a!.x, 'days box is on the left in English').toBeLessThan(b!.x);

  // the landing's certificate box still checks on the Persian page; /en/certificates is the English one (spec 22)
  await pg.getByLabel('Certificate code').fill('TBZ_999999');
  await pg.getByRole('button', { name: 'Verify' }).click();
  await pg.waitForURL(/\/certificates\/TBZ_999999/);
  expect(await langDir(pg)).toEqual(['fa', 'rtl']);
  await ctx.close();
});

test('switching language both ways keeps html lang/dir in step (client navigation)', async ({ browser }) => {
  const { ctx, pg } = await guest(browser, { locale: 'en-US' });
  await pg.goto('/en');
  // the switch is in the header now
  await expect(pg.getByRole('contentinfo').getByRole('link', { name: /^(English|فارسی)$/ })).toHaveCount(0);
  await pg.getByRole('banner').getByRole('link', { name: 'نسخهٔ فارسی' }).click();
  await pg.waitForURL(BASE + '/');
  await expect(pg.getByRole('heading', { level: 1 })).toContainText('دانشگاه تبریز');
  expect(await langDir(pg)).toEqual(['fa', 'rtl']);
  await pg.getByRole('banner').getByRole('link', { name: 'English version' }).click();
  await pg.waitForURL(BASE + '/en');
  await expect(pg.getByRole('heading', { level: 1 })).toContainText('University of Tabriz');
  expect(await langDir(pg)).toEqual(['en', 'ltr']);
  // an English menu link stays in English; a Persian page reached from there switches back
  await pg.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Events' }).click();
  await pg.waitForURL(BASE + '/en/events');
  await expect(pg.getByRole('heading', { level: 1 })).toHaveText('Events');
  expect(await langDir(pg)).toEqual(['en', 'ltr']);
  await pg.getByRole('banner').getByRole('link', { name: 'نسخهٔ فارسی' }).click();
  await pg.waitForURL(BASE + '/events');
  await expect(pg.getByRole('heading', { level: 1 })).toContainText('رویداد');
  expect(await langDir(pg)).toEqual(['fa', 'rtl']);
  await pg.goBack();
  await pg.waitForURL(BASE + '/en/events');
  await expect(pg.getByRole('heading', { level: 1 })).toHaveText('Events');
  expect((await langDir(pg))[1]).toBe('ltr');
  await ctx.close();
});

test('English mobile menu and signed-in user menu', async ({ browser }) => {
  const { ctx: m, pg: mp } = await guest(browser, { locale: 'en-US', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mp.goto('/en');
  await mp.getByRole('button', { name: 'Open menu' }).click();
  const dlg = mp.getByRole('dialog', { name: 'Menu' });
  await expect(dlg.getByRole('link', { name: 'Partner with us' })).toBeVisible();
  await expect(dlg.getByRole('link', { name: 'Join' })).toBeVisible();
  await dlg.getByRole('button', { name: 'Close menu' }).click();
  await expect(dlg).toHaveCount(0);
  expect(await mp.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await m.close();

  const { ctx, pg } = await session(browser, '09351112255');
  await pg.goto('/en');
  await pg.locator('header [aria-haspopup=menu]').click();
  await expect(pg.getByRole('menuitem', { name: 'My account' })).toBeVisible();
  await expect(pg.getByRole('menuitem', { name: 'Log out' })).toBeVisible();
  await ctx.close();
});

test('sitemap and robots: public pages listed, private ones hidden, every URL answers', async ({ request }) => {
  const r = await request.get('/sitemap.xml');
  expect(r.status()).toBe(200);
  const xml = await r.text();
  for (const u of [
    '/en</loc>',
    '/events/kicad-pcb-workshop</loc>',
    '/courses/python-for-electrical-engineers</loc>',
    '/news/ieee-day-2026-report</loc>',
    '/publications/voltage/voltage-12</loc>',
    '/gallery/',
    '/elections/council-6</loc>',
    'hreflang="en"',
  ]) {
    expect(xml).toContain(u);
  }
  expect(xml).not.toContain('/teach');
  expect(xml).not.toContain('/account');
  const rb = await (await request.get('/robots.txt')).text();
  expect(rb).toContain('Disallow: /account');
  expect(rb).toContain('Disallow: /teach');
  expect(rb.trim()).toMatch(/Sitemap: \S+\/sitemap\.xml$/);
  const bad: string[] = [];
  for (const [, u] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const s = (await request.get(u, { maxRedirects: 0 })).status();
    if (s !== 200) bad.push(`${u} → ${s}`);
  }
  expect(bad).toEqual([]);
});

test.afterAll(() => expect(takeErrors()).toEqual([]));
