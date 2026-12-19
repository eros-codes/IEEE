import { expect, test, type Page } from '@playwright/test';
import { SUPER_ADMIN } from '../support/env';
import { BASE, apiAs, guest, rand, revalidate, takeErrors } from '../support/helpers';

/**
 * The English pages beside /en: news, events, about, partner with us, achievements, gallery, speakers and the
 * certificate check. Rule: an item shows in English only with English text of its own, so no Persian leaks into an
 * English page; the header's «EN / فا» leads to the same page in the other language, or to the English section when
 * an item has no English text.
 */
const langDir = (pg: Page) => pg.evaluate(() => [document.documentElement.lang, document.documentElement.dir]);
const persianIn = async (pg: Page) => (await pg.locator('main').innerText()).match(/.{0,25}[؀-ۿ]+.{0,25}/)?.[0] ?? null;
const alternates = (pg: Page) =>
  pg.$$eval('link[rel=alternate][hreflang]', (els) => els.map((e) => (e as HTMLLinkElement).hreflang + '=' + new URL((e as HTMLLinkElement).href).pathname));

test('every English section: English document, no Persian text, twin links both ways', async ({ browser }) => {
  const { ctx, pg } = await guest(browser, { locale: 'en-US' });
  const sections: [string, string][] = [
    ['/en/news', 'News'],
    ['/en/events', 'Events'],
    ['/en/about', 'About us'],
    ['/en/partnership', 'Partner with us'],
    ['/en/achievements', 'Achievements'],
    ['/en/gallery', 'Gallery'],
    ['/en/certificates', 'Verify a certificate'],
    ['/en/privacy', 'Privacy policy'],
    ['/en/terms', 'Terms and conditions'],
    ['/en/refunds', 'Refund policy'],
    ['/en/cookies', 'Cookie policy'],
  ];
  for (const [path, h1] of sections) {
    await pg.goto(path);
    await expect(pg.getByRole('heading', { level: 1 })).toHaveText(h1);
    expect(await langDir(pg), path).toEqual(['en', 'ltr']);
    expect(await persianIn(pg), `no Persian in ${path}`).toBeNull();
    expect(await alternates(pg), path).toEqual(expect.arrayContaining([`fa=${path.slice(3)}`, `en=${path}`]));
    await expect(pg.getByRole('banner').getByRole('link', { name: 'نسخهٔ فارسی' })).toHaveAttribute('href', path.slice(3));
  }
  // the Persian pages point back
  await pg.goto('/about');
  expect(await alternates(pg)).toEqual(expect.arrayContaining(['fa=/about', 'en=/en/about']));
  await expect(pg.getByRole('banner').getByRole('link', { name: 'English version' })).toHaveAttribute('href', '/en/about');
  // a page with no English twin leads to the English home page
  await pg.goto('/courses');
  await expect(pg.getByRole('banner').getByRole('link', { name: 'English version' })).toHaveAttribute('href', '/en');
  await ctx.close();
});

test('news and events: only items with English text, each with its own English page', async ({ browser }) => {
  const { ctx, pg } = await guest(browser, { locale: 'en-US' });
  await pg.goto('/en/news');
  const article = pg.getByRole('link', { name: /300 students celebrated IEEE Day/ }).first();
  await expect(article).toHaveAttribute('href', '/en/news/ieee-day-2026-report');
  await article.click();
  await pg.waitForURL(BASE + '/en/news/ieee-day-2026-report');
  await expect(pg.getByRole('heading', { level: 1 })).toHaveText('300 students celebrated IEEE Day');
  await expect(pg.getByRole('heading', { name: 'What happened?' })).toBeVisible();
  // a news post is the branch's: its media team, not the person who typed it in
  await expect(pg.getByText('Media team', { exact: true })).toBeVisible();
  const fa = await pg.context().newPage();
  await fa.goto('/news/ieee-day-2026-report');
  await expect(fa.getByText('تیم رسانهٔ انجمن', { exact: true })).toBeVisible();
  await expect(fa.getByText('مدیر سایت')).toHaveCount(0);
  await fa.close();
  expect(await persianIn(pg)).toBeNull();
  await expect(pg.getByRole('banner').getByRole('link', { name: 'نسخهٔ فارسی' })).toHaveAttribute('href', '/news/ieee-day-2026-report');

  // English title but no English body (every demo post has one, so this test makes its own): the summary and a way
  // to the Persian article
  const api = await apiAs(SUPER_ADMIN);
  const half = await api.call('POST', 'admin/posts', {
    postType: 'news',
    titleFa: `خبر نیمه‌انگلیسی ${rand(6)}`,
    titleEn: 'A post with an English title only',
    summaryFa: 'خلاصهٔ فارسی این خبر.',
    summaryEn: 'The English summary of this post.',
    bodyFa: '<p>متن فارسی</p>',
    status: 'published',
  });
  await api.dispose();
  await revalidate('posts');
  await pg.goto(`/en/news/${encodeURIComponent(half.slug)}`);
  await expect(pg.getByRole('heading', { level: 1 })).toHaveText('A post with an English title only');
  await expect(pg.getByText('The English summary of this post.')).toBeVisible();
  expect(await persianIn(pg)).toBeNull();
  await expect(pg.getByRole('link', { name: 'The full article is in Persian' })).toHaveAttribute('href', `/news/${encodeURIComponent(half.slug)}`);

  // the English list of events and an event page; registering happens on the Persian page
  await pg.goto('/en/events');
  await pg.getByRole('link', { name: /PCB design with KiCad/i }).click();
  await pg.waitForURL(BASE + '/en/events/kicad-pcb-workshop');
  await expect(pg.getByRole('heading', { level: 1 })).toHaveText(/PCB design with KiCad/i);
  expect(await persianIn(pg)).toBeNull();
  await expect(pg.getByRole('link', { name: 'This page in Persian' })).toHaveAttribute('href', '/events/kicad-pcb-workshop');
  await ctx.close();
});

test('an item with no English text: no English page, and the switch leads to the English section', async ({ browser, request }) => {
  // a published news post with only Persian text
  const api = await apiAs(SUPER_ADMIN);
  const post = await api.call('POST', 'admin/posts', { postType: 'news', titleFa: `خبر فقط فارسی ${rand(6)}`, bodyFa: '<p>متن</p>', status: 'published' });
  await api.dispose();
  await revalidate('posts');
  const r = await request.get(`/en/news/${encodeURIComponent(post.slug)}`, { maxRedirects: 0 });
  expect([307, 308]).toContain(r.status());
  expect(decodeURIComponent(r.headers().location)).toMatch(new RegExp(`^(https?://[^/]+)?/news/${post.slug}$`));
  const { ctx, pg } = await guest(browser);
  await pg.goto(`/news/${encodeURIComponent(post.slug)}`);
  await expect(pg.getByRole('banner').getByRole('link', { name: 'English version' })).toHaveAttribute('href', '/en/news');
  expect(await alternates(pg)).toEqual([]);
  // and it isn't in the English list
  await pg.goto('/en/news');
  await expect(pg.locator(`a[href="/en/news/${encodeURIComponent(post.slug)}"]`)).toHaveCount(0);
  await ctx.close();
});

test('gallery and photo viewer in English; certificate check in English', async ({ browser }) => {
  // an album with only a Persian title stays off the English gallery
  const api = await apiAs(SUPER_ADMIN);
  const titleFa = `آلبوم فقط فارسی ${rand(6)}`;
  const album = await api.call('POST', 'admin/gallery/albums', { titleFa, takenAt: '2026-02-01' });
  await api.call('PATCH', `admin/gallery/albums/${album.id}`, { titleFa, status: 'published' });
  await api.dispose();
  await revalidate('gallery');
  const { ctx, pg } = await guest(browser, { locale: 'en-US' });
  await pg.goto('/en/gallery');
  await expect(pg.getByRole('link', { name: /IEEE Day 2026/ })).toHaveAttribute('href', '/en/gallery/ieee-day-2026');
  await expect(pg.getByRole('link', { name: /Arduino workshop/ })).toBeVisible();
  await expect(pg.getByText(titleFa)).toHaveCount(0);
  await pg.goto('/en/gallery/ieee-day-2026');
  await pg.getByRole('button', { name: 'View photo 1: Student project fair' }).click();
  const viewer = pg.getByRole('dialog', { name: 'Photo 1 of 9' });
  await expect(viewer).toBeVisible();
  await pg.keyboard.press('ArrowRight');
  await expect(pg.getByRole('dialog', { name: 'Photo 2 of 9' })).toBeVisible();
  await pg.getByRole('button', { name: 'Close' }).click();

  await pg.goto('/en/certificates');
  await pg.getByLabel('Certificate code').fill('tbz 999999');
  await pg.getByRole('button', { name: 'Verify' }).click();
  await pg.waitForURL(BASE + '/en/certificates/TBZ_999999');
  await expect(pg.getByRole('heading', { level: 1 })).toHaveText('No certificate with this code');
  expect(await langDir(pg)).toEqual(['en', 'ltr']);
  await ctx.close();
});

test.afterAll(() => expect(takeErrors()).toEqual([]));
