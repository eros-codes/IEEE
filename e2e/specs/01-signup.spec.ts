import { expect, test } from '@playwright/test';
import { BASE, L, guest, logPos, otpFor, rand, takeErrors } from '../support/helpers';

test('signup in three steps (no identity or address), profile edit, logout and login with an SMS code', async ({ browser }) => {
  const phone = '0935' + rand(7);
  const { ctx, pg } = await guest(browser);

  await test.step('1. names, e-mail and phone check (the identity number and birth date are for membership only)', async () => {
    await pg.goto('/signup');
    await expect(pg.getByRole('heading', { name: '۱. اطلاعات شخصی' })).toBeVisible();
    await expect(L(pg, 'کد ملی')).toHaveCount(0);
    await expect(pg.getByRole('group', { name: 'تاریخ تولد' })).toHaveCount(0);
    await L(pg, 'نام').fill('آروین');
    await L(pg, 'نام خانوادگی').fill('ثقفی');
    await L(pg, 'ایمیل').fill(`a${phone}@example.com`);
    await L(pg, 'شماره موبایل').fill(phone);
    const pos = logPos();
    await pg.getByRole('button', { name: 'ارسال کد' }).click();
    await L(pg, 'کد تأیید').fill(await otpFor(phone, pos));
    await pg.getByRole('button', { name: 'مرحلهٔ بعد' }).click();
    await expect(pg.getByRole('heading', { name: '۲. اطلاعات تحصیلی' })).toBeVisible({ timeout: 10_000 });
  });

  await test.step("2. education: faculty → major → degree → specialization (from a master's on)", async () => {
    await pg.getByRole('radio', { name: 'دانشگاه تبریز' }).click();
    const fac = L(pg, 'دانشکده');
    await expect.poll(() => fac.locator('option').count()).toBeGreaterThan(2);
    const opts = await fac.locator('option').allTextContents();
    await fac.selectOption({ label: opts.find((o) => o.includes('برق'))! });
    const maj = L(pg, 'رشتهٔ تحصیلی');
    await expect.poll(() => maj.locator('option').count()).toBeGreaterThan(1);
    await maj.selectOption({ label: 'مهندسی برق' });
    const specs = pg.getByRole('radiogroup', { name: 'گرایش' });
    // a bachelor's has no specialization: it's asked only from a master's on
    await L(pg, 'مقطع').selectOption({ label: 'کارشناسی' });
    await expect(specs).toHaveCount(0);
    await L(pg, 'مقطع').selectOption({ label: 'کارشناسی ارشد' });
    await expect(specs.getByRole('radio').first()).toBeVisible();
    await pg.getByRole('radio', { name: 'مخابرات' }).click();
    await L(pg, 'کد دانشجویی').fill('40312345');
    await pg.getByRole('button', { name: 'مرحلهٔ بعد' }).click();
    await expect(pg.getByRole('heading', { name: '۳. بررسی و ثبت' })).toBeVisible({ timeout: 10_000 });
  });

  await test.step('3. review: the terms must be accepted, then the account opens', async () => {
    await pg.getByRole('button', { name: 'ثبت‌نام' }).click();
    await pg.getByRole('checkbox').click();
    await pg.getByRole('button', { name: 'ثبت‌نام' }).click();
    await pg.waitForURL(BASE + '/account', { timeout: 10_000 });
  });

  await test.step('profile: English name saved; the identity number and residence are optional there', async () => {
    await pg.goto('/account/profile');
    await expect(pg.getByText('تنها برای درخواست عضویت لازم است').first()).toBeVisible();
    await L(pg, 'نام (انگلیسی)').fill('Arvin');
    await L(pg, 'نام خانوادگی (انگلیسی)').fill('Saghafi');
    await pg.getByRole('button', { name: 'ذخیرهٔ تغییرات' }).click();
    await expect(pg.getByText('تغییرات ذخیره شد').first()).toBeVisible();
  });

  await test.step('logout; a private page sends to login and back after the code', async () => {
    await pg.getByRole('button', { name: 'خروج' }).first().click();
    await pg.waitForURL(BASE + '/');
    await pg.goto('/account');
    await pg.waitForURL(/\/login\?next=/);
    await L(pg, 'شماره موبایل').fill(phone);
    const pos = logPos();
    await pg.getByRole('button', { name: 'دریافت کد' }).click();
    const code = await otpFor(phone, pos);
    await pg.locator('input[aria-label="رقم ۱"]').fill(code); // a paste of all five digits
    await pg.waitForURL(BASE + '/account', { timeout: 10_000 });
  });

  await ctx.close();
  expect(takeErrors()).toEqual([]);
});
