import { expect, test } from '@playwright/test';
import { expectSql, sql, userId } from '../support/db';
import { register } from '../support/fixtures';
import { session, takeErrors } from '../support/helpers';
import { SUPER_ADMIN } from '../support/env';

/**
 * Member tiers: the discount for each tier (and for graduates) set in the panel, an admin moving a member to another
 * tier with a reason (the history shows it, the list filters by it), the member seeing their tier and discount, and
 * the checkout taking the tier's percent off the member price — unless the course opts out.
 */
const MEMBER = '09390000201';
const TAG = Date.now().toString(36);
const SLUG = `tier-course-${TAG}`;
let mid = '';
let cid = '';

test.beforeAll(async () => {
  if ((await sql('select count(*) from users where phone=$1', [MEMBER])) === '0') await (await register(MEMBER, 'یاسمن', 'آزمون', `u${MEMBER}@example.com`)).dispose();
  const u = await userId(MEMBER);
  await sql(`delete from memberships where user_id = ${u}`); // a clean start when the spec runs again
  mid = await sql(`insert into memberships (user_id, status, terms_accepted_at, reviewed_at) values (${u}, 'approved', now(), now()) returning id`);
  // 1,000,000 toman; members 800,000
  cid = await sql(
    `insert into courses (slug, title_fa, status, price, member_price, published_at) values ('${SLUG}', 'دورهٔ سطح‌ها ${TAG}', 'published', 10000000, 8000000, now()) returning id`,
  );
});

// the other specs price things without tier discounts
test.afterAll(async () => {
  await sql(`update site_settings set value_fa = '0' where setting_key like 'membership.tier_discount.%'`);
  expect(takeErrors().filter((e) => !/status of (400|409)/.test(e))).toEqual([]);
});

test('tiers: the discounts, moving a member, what the member sees, the checkout', async ({ browser }) => {
  test.setTimeout(180_000);
  const admin = await session(browser, SUPER_ADMIN);
  const pg = admin.pg;

  await test.step('admin: a percent off for each tier and for graduates', async () => {
    await pg.goto('/admin/members?status=approved');
    const box = pg.locator('section[aria-labelledby="tiers-h"]');
    await box.getByLabel('درصد تخفیف طلایی').fill('150');
    await box.getByRole('button', { name: 'ذخیرهٔ تخفیف‌ها' }).click();
    await expect(box.getByText('درصد «طلایی» باید عددی بین ۰ تا ۱۰۰ باشد')).toBeVisible();
    for (const [k, v] of [
      ['آبی', '5'],
      ['نقره‌ای', '10'],
      ['طلایی', '25'],
      ['تحصیلات تکمیلی', '۱۵'],
    ])
      await box.getByLabel(`درصد تخفیف ${k}`).fill(v);
    await box.getByRole('button', { name: 'ذخیرهٔ تخفیف‌ها' }).click();
    await expect(pg.getByText('تخفیف سطح‌ها ذخیره شد').first()).toBeVisible();
    await expectSql(
      `select string_agg(setting_key || '=' || value_fa, ',' order by setting_key) from site_settings where setting_key like 'membership.tier_discount.%'`,
      'membership.tier_discount.blue=5,membership.tier_discount.gold=25,membership.tier_discount.graduate=15,membership.tier_discount.silver=10',
    );
  });

  await test.step('admin: a new member is blue; moving them needs a reason, and the history shows it', async () => {
    await pg.goto(`/admin/members?status=approved&id=${mid}`);
    const t = pg.getByTestId('member-tier');
    await expect(t.getByText('سطح آبی')).toBeVisible();
    await t.getByLabel('سطح جدید').selectOption({ label: 'طلایی' });
    await t.getByRole('button', { name: 'تغییر سطح' }).click();
    await expect(t.getByText('دلیل تغییر سطح رو بنویس؛ توی تاریخچه می‌مونه')).toBeVisible();
    await t.getByLabel('دلیل').fill('عضو شورای مرکزی');
    await t.getByRole('button', { name: 'تغییر سطح' }).click();
    await expect(pg.getByText('سطح عضو به طلایی تغییر کرد').first()).toBeVisible();
    await expect(t.getByText('سطح طلایی')).toBeVisible();
    await expect(t.getByRole('list', { name: 'تاریخچهٔ سطح' })).toContainText('آبی ← طلایی');
    await expect(t.getByRole('list', { name: 'تاریخچهٔ سطح' })).toContainText('«عضو شورای مرکزی»');
    await expectSql(`select tier from memberships where id = ${mid}`, 'gold');
    // the list: filter by tier
    await pg.getByLabel('سطح', { exact: true }).selectOption({ label: 'طلایی' });
    await expect(pg).toHaveURL(/tier=gold/);
    await expect(pg.locator('tbody tr').filter({ hasText: 'یاسمن' })).toHaveCount(1);
    await pg.getByLabel('سطح', { exact: true }).selectOption({ label: 'نقره‌ای' });
    await expect(pg.locator('tbody tr').filter({ hasText: 'یاسمن' })).toHaveCount(0);
  });

  const member = await session(browser, MEMBER);
  await test.step('the member sees their tier, their discount and every tier’s', async () => {
    await member.pg.goto('/account/membership');
    const box = member.pg.getByTestId('my-tier');
    await expect(box.getByText('سطح طلایی', { exact: true })).toBeVisible();
    await expect(box.getByText(/۲۵٪ تخفیف سطح طلایی/)).toBeVisible();
    await expect(box.getByRole('list', { name: 'تخفیف هر سطح' })).toContainText('۱۵٪');
  });

  await test.step('checkout: member price, then 25% off it', async () => {
    // 800,000 − 25% = 600,000 toman
    await member.pg.goto(`/courses/${SLUG}/checkout`);
    await expect(member.pg.getByText('تخفیف سطح طلایی', { exact: true })).toBeVisible();
    await expect(member.pg.getByRole('button', { name: 'پرداخت ۶۰۰,۰۰۰ تومان' })).toBeVisible();
    await expect(member.pg.getByText(/تخفیف اعضا و تخفیف سطح طلایی به‌طور خودکار اعمال شد/)).toBeVisible();
  });

  await test.step('the course opts out: back to the member price', async () => {
    await pg.goto(`/admin/courses/${cid}`);
    const box = pg.locator('section[aria-labelledby="pr-t"]');
    await box.getByRole('switch', { name: 'تخفیف سطح اعضا' }).uncheck();
    await box.getByRole('button', { name: 'ذخیرهٔ قیمت' }).click();
    await expect(pg.getByText('قیمت دوره ذخیره شد').first()).toBeVisible();
    await expectSql(`select tier_discount from courses where id = ${cid}`, 'f');
    await member.pg.reload();
    await expect(member.pg.getByRole('button', { name: 'پرداخت ۸۰۰,۰۰۰ تومان' })).toBeVisible();
    await expect(member.pg.getByText('تخفیف سطح طلایی', { exact: true })).toHaveCount(0);
  });

  await member.ctx.close();
  await admin.ctx.close();
});
