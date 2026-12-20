import { expect, test } from '@playwright/test';
import { BASE, L, fromLog, guest, logPos, otpFor, session, takeErrors } from '../support/helpers';

/** Runs last: it changes the super admin's password and the reset signs out every other session. */
const ADMIN = '09120000000';
const EMAIL = 'admin@ieee-tabriz.ir';

test('password: set, e-mail confirm, password login (wrong then right), forgot-password reset signs out the rest', async ({ browser }) => {
  const { ctx, pg } = await guest(browser);

  await test.step('sign in with a code and land back on the profile', async () => {
    await pg.goto('/login?next=/account/profile');
    await L(pg, 'شماره موبایل').fill(ADMIN);
    const pos = logPos();
    await pg.getByRole('button', { name: 'دریافت کد' }).click();
    await pg.locator('input[aria-label="رقم ۱"]').fill(await otpFor(ADMIN, pos));
    await pg.waitForURL(BASE + '/account/profile', { timeout: 10_000 });
  });

  await test.step('set a password; confirm the e-mail with a code', async () => {
    await pg.getByRole('button', { name: /^(تعیین رمز|تغییر رمز)$/ }).click();
    if (await pg.getByLabel('رمز فعلی').count()) await L(pg, 'رمز فعلی').fill('Secret123x');
    await L(pg, 'رمز جدید').fill('Secret123x');
    await pg.getByRole('button', { name: 'ذخیرهٔ رمز' }).click();
    await expect(pg.getByText(/رمز عبور (ذخیره شد|عوض شد)/)).toBeVisible();
    await pg.getByRole('button', { name: /^(تأیید ایمیل|تغییر ایمیل)$/ }).click();
    const pos = logPos();
    await pg.getByRole('button', { name: 'ارسال کد' }).click();
    const code = await fromLog(new RegExp(`to ${EMAIL.replace(/\./g, '\\.')}:.*?(\\d{5})`), pos, 'e-mail code');
    await pg.getByLabel('کد تأیید').fill(code);
    await pg.getByRole('button', { name: 'تأیید', exact: true }).click();
    await expect(pg.getByText('ایمیل تأیید شد').first()).toBeVisible();
  });

  await test.step('log out; a wrong password is refused, the right one works with the e-mail as login', async () => {
    await pg.getByRole('navigation', { name: 'حساب کاربری' }).getByRole('button', { name: 'خروج' }).click();
    await pg.waitForURL(BASE + '/');
    await pg.goto('/login');
    await pg.getByRole('button', { name: 'ورود با رمز عبور' }).click();
    await L(pg, 'شماره موبایل یا ایمیل').fill(EMAIL);
    await L(pg, 'رمز عبور').fill('wrong1234');
    await pg.getByRole('button', { name: 'ورود', exact: true }).click();
    await expect(pg.getByText('نام کاربری یا رمز عبور اشتباه است').first()).toBeVisible();
    await L(pg, 'رمز عبور').fill('Secret123x');
    await pg.getByRole('button', { name: 'ورود', exact: true }).click();
    await pg.waitForURL(BASE + '/account', { timeout: 10_000 });
  });

  await test.step('forgot password in another browser; the first session is signed out by the reset', async () => {
    const other = await guest(browser);
    const q = other.pg;
    await q.goto('/login');
    await q.getByRole('button', { name: 'ورود با رمز عبور' }).click();
    await q.getByRole('button', { name: 'رمز را فراموش کرده‌ام' }).click();
    await L(q, 'شماره موبایل').fill(ADMIN);
    const pos = logPos();
    await q.getByRole('button', { name: 'دریافت کد' }).click();
    await q.locator('input[aria-label="رقم ۱"]').fill(await otpFor(ADMIN, pos));
    await L(q, 'رمز عبور جدید').fill('Newpass456y');
    await q.getByRole('button', { name: 'ذخیرهٔ رمز جدید' }).click();
    await expect(q.getByRole('heading', { name: 'ورود با رمز عبور' })).toBeVisible();
    await L(q, 'رمز عبور').fill('Newpass456y');
    await q.getByRole('button', { name: 'ورود', exact: true }).click();
    await q.waitForURL(BASE + '/account', { timeout: 10_000 });
    await other.ctx.close();
    // the reset revoked every earlier session: the first browser goes back to the login page
    await pg.goto('/account/profile');
    await pg.waitForURL(/\/login/, { timeout: 10_000 });
    // and the old password no longer works
    const st = await pg.evaluate(
      async (email) =>
        (await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: email, password: 'Secret123x' }) }))
          .status,
      EMAIL,
    );
    expect(st).toBe(401);
  });
  await ctx.close();
  // cached admin sessions of earlier specs are gone too
  const s = await session(browser, ADMIN);
  await s.pg.goto('/admin');
  await expect(s.pg.getByRole('heading', { name: 'پیشخوان', level: 1 })).toBeVisible();
  await s.ctx.close();
});

test.afterAll(() => expect(takeErrors().filter((e) => !/status of (400|401|403|404|409)/.test(e))).toEqual([]));
