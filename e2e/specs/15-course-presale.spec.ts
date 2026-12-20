import { expect, test } from '@playwright/test';
import { sql, userId } from '../support/db';
import { apiAs, revalidate, session, takeErrors } from '../support/helpers';
import { SUPER_ADMIN } from '../support/env';

/**
 * A pre-sale: a «به‌زودی» course bought before it's published. The buyer pays through the (mock) bank, is told
 * when it comes out, asks for a full refund from the course page, and finance refunds it from the payments page.
 */
const SLUG = 'presale-signals';
const BUYER = '09352406547'; // رضا مقدم
let id: string;
// thirty days from now, Tehran calendar
const day = (() => {
  const d = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date()));
  d.setUTCDate(d.getUTCDate() + 30);
  return d.toISOString().slice(0, 10);
})();

test.beforeAll(async () => {
  const admin = await apiAs(SUPER_ADMIN);
  const c = await admin.call('POST', 'admin/courses', { slug: SLUG, titleFa: 'مدارهای مجتمع آنالوگ', titleEn: 'Analog Integrated Circuits', price: '3000000' });
  id = c.id;
  await admin.call('PUT', `admin/courses/${id}/curriculum`, { sections: [{ titleFa: 'تقویت‌کننده‌ها', lessons: [{ titleFa: 'آینهٔ جریان' }, { titleFa: 'تقویت‌کنندهٔ تفاضلی' }] }] });
  await admin.call('POST', `admin/courses/${id}/announce`, { on: true });
  await admin.call('POST', `admin/courses/${id}/presale`, { on: true, startsOn: day });
  await admin.dispose();
  await revalidate('courses');
});

test.afterAll(async () => {
  const admin = await apiAs(SUPER_ADMIN);
  await admin.call('POST', `admin/courses/${id}/presale`, { on: false });
  await admin.call('POST', `admin/courses/${id}/announce`, { on: false });
  await admin.dispose();
  await revalidate('courses');
});

test('buy before publishing, then ask for the money back; finance refunds it', async ({ browser }) => {
  test.setTimeout(180_000);
  const { ctx, pg } = await session(browser, BUYER);

  await test.step('the card and page say pre-sale, with the day', async () => {
    await pg.goto('/courses');
    await expect(pg.locator(`a[href="/courses/${SLUG}"]`).getByText('پیش‌خرید')).toBeVisible();
    await pg.goto(`/courses/${SLUG}`);
    await expect(pg.getByText('تقویت‌کنندهٔ تفاضلی')).toBeVisible();
    await expect(pg.getByText(/^انتشار ۱۴/).first()).toBeVisible();
    await expect(pg.getByText('هر زمان که بخواهید می‌توانید کل مبلغ را پس بگیرید', { exact: false })).toBeVisible();
  });

  await test.step('checkout says it plainly; the mock bank; the result page has no «start»', async () => {
    await pg.getByRole('link', { name: 'پیش‌خرید دوره' }).click();
    await pg.waitForURL(/\/checkout$/);
    await expect(pg.getByText('این خرید یک پیش‌خرید است', { exact: false })).toBeVisible();
    await pg.getByRole('checkbox').check();
    await pg.getByRole('button', { name: /^پرداخت/ }).click();
    await pg.waitForURL(/\/payments\/mock\//);
    await pg.getByRole('link', { name: 'پرداخت موفق' }).click();
    await expect(pg.getByRole('heading', { name: 'پرداخت موفق بود' })).toBeVisible({ timeout: 15_000 });
    await expect(pg.getByText('پیش‌خرید «مدارهای مجتمع آنالوگ» انجام شد', { exact: false })).toBeVisible();
    await expect(pg.getByRole('link', { name: 'شروع دوره' })).toHaveCount(0);
  });

  await test.step('my courses: pre-bought, no player', async () => {
    await pg.goto('/account/courses');
    const row = pg.locator('article', { hasText: 'مدارهای مجتمع آنالوگ' });
    await expect(row.getByText('پیش‌خرید', { exact: true })).toBeVisible();
    await expect(row.getByRole('link', { name: 'صفحهٔ دوره' })).toBeVisible();
  });

  await test.step('ask for a refund from the course page (with a confirmation)', async () => {
    await pg.goto(`/courses/${SLUG}`);
    await expect(pg.getByText('پیش‌خرید انجام شد', { exact: false })).toBeVisible();
    await pg.getByRole('button', { name: 'درخواست بازپرداخت کامل' }).click();
    await pg.getByRole('button', { name: 'بله، وجه را بازگردانید' }).click();
    await expect(pg.getByText('درخواست بازپرداخت شما ثبت شده است', { exact: false })).toBeVisible();
    expect(await sql(`select refund_requested_at is not null from enrollments where course_id=${id} and user_id=${await userId(BUYER)}`)).toBe('t');
  });
  await ctx.close();

  await test.step('finance: the request tab, the reason filled in, the refund', async () => {
    const admin = await session(browser, SUPER_ADMIN);
    await admin.pg.goto('/admin/payments');
    await admin.pg.getByRole('button', { name: /درخواست بازپرداخت/ }).click();
    const row = admin.pg.locator('tr', { hasText: 'رضا' });
    await expect(row).toHaveCount(1);
    await row.getByRole('button', { name: 'بازگشت وجه' }).click();
    await expect(admin.pg.getByRole('textbox')).toHaveValue(/درخواست خریدار/);
    await admin.pg.getByRole('button', { name: 'ثبت بازگشت وجه' }).click();
    await expect(admin.pg.getByText('درخواست بازپرداختی منتظر نیست.')).toBeVisible();
    expect(await sql(`select status from enrollments where course_id=${id} and user_id=${await userId(BUYER)}`)).toBe('refunded');
    await admin.ctx.close();
  });
  expect(takeErrors()).toEqual([]);
});
