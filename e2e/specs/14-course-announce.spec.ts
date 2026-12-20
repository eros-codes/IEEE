import { expect, test } from '@playwright/test';
import { sql } from '../support/db';
import { apiAs, guest, revalidate, session, takeErrors } from '../support/helpers';
import { SUPER_ADMIN } from '../support/env';

/**
 * A course announced before it's published («به‌زودی»): the card and page say so, the whole planned syllabus is
 * listed, nothing can be bought, «خبرم کن» puts a signed-in visitor on the list, and the admin sees the list.
 */
const SLUG = 'coming-soon-signals';
const VISITOR = '09351112266';
let id: string;

test.beforeAll(async () => {
  const admin = await apiAs(SUPER_ADMIN);
  const c = await admin.call('POST', 'admin/courses', {
    slug: SLUG,
    titleFa: 'سیگنال‌ها و سیستم‌ها با MATLAB',
    titleEn: 'Signals and Systems with MATLAB',
    summaryFa: 'دوره‌ای که ویدیوهایش به‌زودی منتشر می‌شود.',
    price: '7500000',
  });
  id = c.id;
  await admin.call('PUT', `admin/courses/${id}/curriculum`, {
    sections: [{ titleFa: 'مبانی', lessons: [{ titleFa: 'سیگنال‌های پیوسته و گسسته' }, { titleFa: 'کانولوشن' }] }],
  });
  await admin.call('POST', `admin/courses/${id}/announce`, { on: true });
  await admin.dispose();
  await revalidate('courses');
});

test.afterAll(async () => {
  const admin = await apiAs(SUPER_ADMIN);
  await admin.call('POST', `admin/courses/${id}/announce`, { on: false });
  await admin.dispose();
  await revalidate('courses');
});

test('guest: «به‌زودی» on the card and page, planned syllabus, «خبرم کن» asks to log in', async ({ browser }) => {
  const { ctx, pg } = await guest(browser);
  await pg.goto('/courses');
  const card = pg.locator(`a[href="/courses/${SLUG}"]`);
  await expect(card.getByText('به‌زودی')).toBeVisible();
  await expect(card.getByText('خبرم کن')).toBeVisible();
  await card.click();
  await expect(pg.getByRole('heading', { level: 1 })).toContainText('سیگنال‌ها');
  await expect(pg.getByText('کانولوشن')).toBeVisible();
  await expect(pg.getByRole('link', { name: 'خرید و شروع دوره' })).toHaveCount(0);
  await expect(pg.getByText('۷۵۰,۰۰۰ تومان').first()).toBeVisible();
  await pg.getByRole('link', { name: 'خبرم کن' }).click();
  await pg.waitForURL(new RegExp(`/login\\?next=%2Fcourses%2F${SLUG}`));
  await ctx.close();
  expect(takeErrors()).toEqual([]);
});

test('visitor joins the list, the admin sees them, the visitor leaves it', async ({ browser }) => {
  const { ctx, pg } = await session(browser, VISITOR);
  await pg.goto(`/courses/${SLUG}`);
  await pg.getByRole('button', { name: 'خبرم کن' }).click();
  await expect(pg.getByText('در فهرست انتظار هستید')).toBeVisible();
  expect(await sql(`select count(*) from course_waitlist where course_id=${id}`)).toBe('1');

  const admin = await session(browser, SUPER_ADMIN);
  await admin.pg.goto(`/admin/courses/${id}`);
  const box = admin.pg.locator('section', { has: admin.pg.getByRole('heading', { name: 'لیست «خبرم کن»' }) });
  await expect(box.getByText('آروین ثقفی')).toBeVisible();
  await expect(box.getByText(VISITOR)).toBeVisible();
  await expect(admin.pg.getByRole('switch', { name: /نمایش در سایت به‌عنوان «به‌زودی»/ })).toBeChecked();
  await admin.ctx.close();

  await pg.reload();
  await pg.getByRole('button', { name: 'دیگر خبرم نکن' }).click();
  await expect(pg.getByRole('button', { name: 'خبرم کن' })).toBeVisible();
  expect(await sql(`select count(*) from course_waitlist where course_id=${id}`)).toBe('0');
  await ctx.close();
  expect(takeErrors()).toEqual([]);
});
