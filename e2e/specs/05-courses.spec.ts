import { expect, test, type Page } from '@playwright/test';
import { sql } from '../support/db';
import { BASE, guest, session, takeErrors } from '../support/helpers';

const SLUG = 'python-for-electrical-engineers';
const BUYER = '09900000006';
const RIGHT: Record<string, string> = { 'print(2 ** 3)': '8', ولتاژ: 'float', 'range(3)': '۳ بار' };
const WRONG: Record<string, string> = { 'print(2 ** 3)': '6', ولتاژ: 'int', 'range(3)': '۲ بار' };

/** Plays the lesson on screen to the end (8 s clips) and waits for the 'seen' message. */
async function watchLesson(pg: Page, title: string) {
  await expect(pg.locator('h2', { hasText: title })).toBeVisible({ timeout: 10_000 });
  await expect(pg.getByText('این درس دیده شد')).toHaveCount(0, { timeout: 10_000 });
  await expect(pg.locator('video').first()).toBeVisible();
  await pg.waitForFunction(() => (document.querySelector('video')?.readyState ?? 0) >= 2, undefined, { timeout: 15_000 });
  await pg.evaluate(() => {
    const v = document.querySelector('video')!;
    v.muted = true;
    return v.play();
  });
  await pg.waitForFunction(() => document.querySelector('video')!.ended, undefined, { timeout: 30_000 });
  await expect(pg.getByText(/این درس دیده شد|آزمون پایانی فعال شد|دوره را به پایان رساندید/).first()).toBeVisible({ timeout: 10_000 });
}

async function answerAll(pg: Page, table: Record<string, string>) {
  for (let i = 0; i < 3; i++) {
    const q = await pg.locator('h2[id^="q-"]').innerText();
    const key = Object.keys(table).find((k) => q.includes(k))!;
    await pg.getByRole('radiogroup').getByText(table[key], { exact: true }).click();
    await expect(pg.getByText('ذخیره شد').first()).toBeVisible({ timeout: 5_000 });
    if (i < 2) await pg.getByRole('button', { name: 'سؤال بعدی' }).click();
  }
}

test('guest: course list, filters, detail, free previews play, buying asks to log in', async ({ browser }) => {
  const { ctx, pg } = await guest(browser);
  await pg.goto('/courses');
  await expect(pg.getByRole('heading', { name: 'دوره‌ها', exact: true })).toBeVisible();
  const chips = pg.getByRole('navigation', { name: 'فیلتر دوره‌ها' });
  const cards = pg.locator('main a[href^="/courses/"]');
  const all = await cards.count();
  await chips.getByRole('link', { name: 'مقدماتی', exact: true }).click();
  await pg.waitForURL(/level=beginner/);
  // the chip is marked and the list follows it, without a reload
  await expect(chips.getByRole('link', { name: 'مقدماتی', exact: true })).toHaveAttribute('aria-current', 'true');
  await expect(chips.getByRole('link', { name: 'همهٔ سطح‌ها' })).not.toHaveAttribute('aria-current', 'true');
  await expect.poll(() => cards.count()).toBeLessThan(all);
  // «رایگان» only while a free course is out (none in the demo data): a chip that always came up empty looked broken
  await expect(chips.getByRole('link', { name: 'رایگان', exact: true })).toHaveCount(0);
  await expect(chips.getByRole('link', { name: 'پیشرفته', exact: true })).toHaveCount(0); // no advanced course either
  // a chip in use stays, so the filter can be undone, even when nothing matches it
  await pg.goto('/courses?free=1');
  await expect(chips.getByRole('link', { name: 'رایگان', exact: true })).toHaveAttribute('aria-current', 'true');
  await chips.getByRole('link', { name: 'همهٔ سطح‌ها' }).click();
  await pg.waitForURL((u) => !u.search.includes('level='));
  await pg.goto('/courses?q=پایتون');
  await expect(pg.getByText(/دوره برای «پایتون»/)).toBeVisible();
  await pg.goto('/courses/' + SLUG);
  await expect(pg.getByRole('heading', { level: 1 })).toContainText('پایتون');
  // the buy box plays the first free lesson in place
  await pg.getByRole('button', { name: /پخش ویدیوی معرفی/ }).click();
  await pg.waitForFunction(() => (document.querySelector('video')?.currentTime ?? 0) > 0.5, undefined, { timeout: 15_000 });
  // a free lesson in the curriculum opens in a dialog
  await pg.getByRole('button', { name: /نصب پایتون/ }).click();
  const dlg = pg.getByRole('dialog');
  await expect(dlg.locator('video')).toBeVisible();
  await pg.waitForFunction(() => ((document.querySelector('dialog video') as HTMLVideoElement | null)?.currentTime ?? 0) > 0.5, undefined, { timeout: 15_000 });
  await pg.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await pg.getByRole('link', { name: 'خرید و شروع دوره' }).click();
  await pg.waitForURL(new RegExp(`/login\\?next=%2Fcourses%2F${SLUG}%2Fcheckout`));
  // the player is private too
  const r = await pg.request.get(`${BASE}/courses/${SLUG}/learn`, { maxRedirects: 0 });
  expect(r.status()).toBe(307);
  expect(r.headers()['location']).toContain('/login?next=');
  await ctx.close();
});

test('buy, watch every lesson, fail the exam, retry, pass, certificate', async ({ browser }) => {
  test.setTimeout(300_000);
  const { ctx, pg } = await session(browser, BUYER);

  await test.step('checkout: wrong code, good code, terms required, mock bank, result', async () => {
    await pg.goto('/courses/' + SLUG);
    await pg.getByRole('link', { name: 'خرید و شروع دوره' }).click();
    await pg.waitForURL(/\/checkout$/);
    await expect(pg.getByRole('button', { name: /^پرداخت/ })).toBeVisible();
    await pg.getByPlaceholder('کد تخفیف').fill('NOPE');
    await pg.getByRole('button', { name: 'اعمال' }).click();
    await expect(pg.getByRole('alert').first()).toBeVisible();
    await pg.getByPlaceholder('کد تخفیف').fill('crs30');
    await pg.getByRole('button', { name: 'اعمال' }).click();
    const pay = pg.getByRole('button', { name: 'پرداخت ۶۲۳,۰۰۰ تومان' });
    await expect(pay).toBeVisible();
    await pay.click();
    await expect(pg.getByText('برای ادامه، پذیرش قوانین الزامی است').first()).toBeVisible();
    await pg.getByRole('checkbox').check();
    await pay.click();
    await pg.waitForURL(/\/payments\/mock\//);
    await pg.getByRole('link', { name: 'پرداخت موفق' }).click();
    await pg.waitForURL(/\/payments\/result\?payment=success.*back=%2Fcourses%2F/, { timeout: 15_000 });
    await expect(pg.getByRole('heading', { name: 'پرداخت موفق بود' })).toBeVisible();
    await expect(pg.getByText('برای شما باز شد').first()).toBeVisible();
    await expect(pg.getByText('۶۲۳,۰۰۰ تومان').first()).toBeVisible();
    await expect(pg.getByText('کد پیگیری').first()).toBeVisible();
    await pg.getByRole('link', { name: 'شروع دوره' }).click();
    await pg.waitForURL(new RegExp(`/courses/${SLUG}/learn`));
  });

  await test.step('learn: four lessons to the end, then the exam opens', async () => {
    await expect(pg.getByRole('heading', { name: 'معرفی دوره' })).toBeVisible({ timeout: 10_000 });
    const titles = ['معرفی دوره', 'نصب پایتون', 'متغیرها و انواع داده', 'شرط و حلقه'];
    for (const [i, t] of titles.entries()) {
      await watchLesson(pg, t);
      if (i < 3) await pg.getByRole('button', { name: 'درس بعدی' }).click();
    }
    await expect(pg.getByRole('link', { name: /شرکت در آزمون|شروع آزمون/ })).toBeVisible({ timeout: 10_000 });
  });

  await test.step('exam: wrong answers kept over a reload → fail (no answer key yet) → retry → pass with review', async () => {
    await pg.getByRole('link', { name: /شرکت در آزمون|شروع آزمون/ }).click();
    await pg.waitForURL(/\/exam$/);
    await pg.getByRole('button', { name: 'شروع آزمون' }).click();
    await expect(pg.getByRole('timer')).toBeVisible();
    await answerAll(pg, WRONG);
    await pg.reload();
    await expect(pg.getByRole('timer')).toBeVisible();
    await expect(pg.locator('input[type=radio]:checked')).toHaveCount(1);
    await pg.getByRole('button', { name: 'ثبت نهایی آزمون' }).click();
    const dlg = pg.getByRole('dialog');
    await expect(dlg.getByText('به همهٔ سؤال‌ها پاسخ داده‌اید')).toBeVisible();
    await dlg.getByRole('button', { name: 'ثبت نهایی' }).click();
    await expect(pg.getByRole('heading', { name: 'این بار قبول نشدی' })).toBeVisible();
    await expect(pg.getByText('۰٪').first()).toBeVisible();
    // a failed attempt with tries left must not show the answer key (it would make the retry trivial)
    await expect(pg.getByText('پاسخ شما')).toHaveCount(0);
    await expect(pg.getByText('پاسخ‌های درست پس از قبولی یا پس از آخرین فرصت نمایش داده می‌شوند.')).toBeVisible();
    await pg.getByRole('button', { name: 'تلاش دوباره' }).click();
    await expect(pg.getByRole('timer')).toBeVisible();
    await answerAll(pg, RIGHT);
    await pg.getByRole('button', { name: 'ثبت نهایی' }).first().click();
    await pg.getByRole('dialog').getByRole('button', { name: 'ثبت نهایی' }).click();
    await expect(pg.getByRole('heading', { name: 'قبول شدید!' })).toBeVisible();
    await expect(pg.getByText('۱۰۰٪').first()).toBeVisible();
    await expect(pg.getByText('پاسخ شما')).toHaveCount(3); // passed: the review opens
    // the certificate is made by a background job
    await expect(async () => {
      await pg.reload();
      await expect(pg.getByRole('link', { name: 'دیدن گواهی' })).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 25_000 });
  });

  await test.step('account: my courses, certificates, public verification', async () => {
    await pg.goto('/account/courses');
    const row = pg.locator('article').filter({ hasText: 'پایتون' });
    await expect(row.getByText('گواهی صادر شد')).toBeVisible();
    await expect(row.getByRole('link', { name: 'دیدن گواهی' })).toBeVisible();
    await pg.goto('/account/certificates');
    await expect(pg.getByText('گواهی پایان دوره').first()).toBeVisible();
    await expect(pg.getByText('نمره ۱۰۰٪').first()).toBeVisible();
    const code = (await pg.locator('p.mono').first().innerText()).trim();
    await pg.getByRole('link', { name: 'صفحهٔ استعلام' }).first().click();
    await pg.waitForURL(new RegExp('/certificates/' + code));
    await expect(pg.getByText('این گواهی معتبر است').first()).toBeVisible();
  });
  await ctx.close();
});

test('news: type tabs, category, search, article with one view per tab, tag, 404', async ({ browser }) => {
  const { ctx, pg } = await guest(browser);
  await pg.goto('/news');
  await expect(pg.getByRole('heading', { name: 'اخبار و وبلاگ' })).toBeVisible();
  await pg.getByRole('navigation', { name: 'نوع مطلب' }).getByRole('link', { name: 'وبلاگ' }).click();
  await pg.waitForURL(/type=blog/);
  await expect(pg.getByRole('heading', { name: 'آخرین اخبار' })).toBeVisible();
  await pg.goto('/news');
  const cat = pg.getByRole('complementary').getByRole('link').first();
  const catName = await cat.locator('span').first().innerText();
  await cat.click();
  await pg.waitForURL(/category=/);
  await expect(pg.getByText(`دسته‌بندی «${catName}»`).first()).toBeVisible();
  await pg.goto('/news?q=zzzz');
  await expect(pg.getByRole('heading', { name: 'مطلبی یافت نشد' })).toBeVisible();

  const slug = 'ieee-day-2026-report';
  const views = async () => Number(await sql('select view_count from posts where slug=$1', [slug]));
  const before = await views();
  await pg.goto('/news/' + slug);
  await expect(pg.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(pg.locator('.prose')).toBeVisible();
  await expect.poll(views, { timeout: 8_000 }).toBe(before + 1);
  await pg.reload();
  await pg.waitForTimeout(3_800);
  expect(await views(), 'counted once per tab').toBe(before + 1);
  expect((await pg.locator('script[type="application/ld+json"]').allTextContents()).join('\n')).toContain('"NewsArticle"'); // breadcrumbs have their own block
  const tag = pg.getByRole('list', { name: 'برچسب‌ها' }).getByRole('link').first();
  if (await tag.count()) {
    await tag.click();
    await pg.waitForURL(/tag=/);
    await expect(pg.getByText(/برچسب «/)).toBeVisible();
  }
  await pg.goto('/news/no-such-post');
  await expect(pg.getByText(/یافت نشد|۴۰۴/).first()).toBeVisible();
  await ctx.close();
});

test.afterAll(() => expect(takeErrors()).toEqual([]));
