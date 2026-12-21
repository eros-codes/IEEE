import { expect, test } from '@playwright/test';
import { sql, userId } from '../support/db';
import { register } from '../support/fixtures';
import { apiAs, media, nationalCode, revalidate, session, takeErrors } from '../support/helpers';
import { SUPER_ADMIN } from '../support/env';

/**
 * Signing up is free, membership has a one-time fee (an admin sets it; a share goes to a charity) and comes with an
 * RFID card; articles sent to the publication by any user; and elections switched off for the whole site.
 */
const MEMBER = '09390000161';
const AUTHOR = '09390000162';
const expectSql = async (q: string, v: string) => expect.poll(() => sql(q), { timeout: 10_000 }).toBe(v);

test.beforeAll(async () => {
  for (const [p, f] of [
    [MEMBER, 'مهسا'],
    [AUTHOR, 'کیان'],
  ])
    // already there after a failed attempt (Playwright reruns beforeAll in a fresh worker): start from a clean slate
    if ((await sql('select count(*) from users where phone=$1', [p])) === '0') await (await register(p, f, 'آزمون', `u${p}@example.com`)).dispose();
    else {
      const id = await userId(p);
      await sql(`delete from article_submissions where user_id = ${id}`);
      await sql(`delete from memberships where user_id = ${id}`);
    }
  await sql(`update users set profile_completed_at = now() where phone = '${MEMBER}'`);
  // what membership asks for beyond sign-up: the identity number and birth date (through the API: the number is
  // stored encrypted) and the residence
  const me = await apiAs(MEMBER);
  await me.call('PATCH', 'me/profile', { nationalCode: nationalCode('007' + MEMBER.slice(-6)), birthDate: '2004-07-02' });
  await me.dispose();
  const id = await userId(MEMBER);
  await sql(
    `insert into user_residence (user_id, province_id, city_id, address, postal_code) select ${id}, c.province_id, c.id, 'تبریز، خیابان امام', '5166616471' from cities c where not exists (select 1 from user_residence r where r.user_id = ${id}) order by c.id limit 1`,
  );
});

test.afterAll(async () => {
  const admin = await apiAs(SUPER_ADMIN);
  await admin.call('PUT', 'admin/memberships/terms', { fee: '0', charityPercent: 0, charityName: null });
  await admin.call('PUT', 'admin/elections/site', { enabled: true });
  await admin.dispose();
  await revalidate('site', 'elections');
  expect(takeErrors()).toEqual([]);
});

test('paid membership: the admin sets the fee, approval waits for payment, the mock bank, the card', async ({ browser }) => {
  test.setTimeout(180_000);
  const admin = await session(browser, SUPER_ADMIN);

  await test.step('the fee and the charity share, set in the members page', async () => {
    await admin.pg.goto('/admin/members');
    await admin.pg.getByLabel('مبلغ (تومان)').fill('۲۵۰۰۰۰');
    await admin.pg.getByLabel('سهم خیریه (درصد)').fill('20');
    await admin.pg.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await expect(admin.pg.getByText(/فعلاً ۲۵۰.۰۰۰ تومان/)).toBeVisible();
  });

  const { ctx, pg } = await session(browser, MEMBER);
  await test.step('the request form tells the fee and where it goes', async () => {
    await pg.goto('/account/membership');
    await expect(pg.getByTestId('membership-fee')).toContainText('۲۰٪');
    await pg.getByRole('button', { name: 'رباتیک' }).click();
    await pg.getByRole('checkbox').check();
    await pg.getByRole('button', { name: 'ارسال درخواست' }).click();
    await expect(pg.getByRole('heading', { name: 'درخواست شما ثبت شد' })).toBeVisible();
  });

  await test.step('approved: waiting for the payment', async () => {
    const id = await sql(`select id from memberships where user_id = ${await userId(MEMBER)}`);
    await admin.pg.goto(`/admin/members?id=${id}`);
    await admin.pg.getByRole('button', { name: 'تأیید عضویت' }).click();
    await admin.pg.getByRole('tab', { name: /منتظر پرداخت/ }).click();
    await expect(admin.pg.getByRole('cell', { name: /مهسا/ }).first()).toBeVisible();
    await expectSql(`select status, fee, charity_percent from memberships where id = ${id}`, 'awaiting_payment|2500000|20');
  });

  await test.step('pays through the mock bank and becomes a member', async () => {
    await pg.goto('/account/membership');
    await expect(pg.getByRole('heading', { name: 'درخواست شما تأیید شد' })).toBeVisible();
    await pg.getByRole('button', { name: /^پرداخت/ }).click();
    await pg.waitForURL(/\/payments\/mock\//);
    await pg.getByRole('link', { name: 'پرداخت موفق' }).click();
    await expect(pg.getByRole('heading', { name: 'پرداخت موفق بود' })).toBeVisible({ timeout: 15_000 });
    await expect(pg.getByText('عضویت شما فعال شد', { exact: false })).toBeVisible();
    await pg.getByRole('link', { name: 'صفحهٔ عضویت' }).first().click();
    await expect(pg.getByRole('heading', { name: 'عضو IEEE دانشگاه تبریز هستی' })).toBeVisible();
    await expect(pg.getByTestId('membership-chip')).toContainText('هنگام تحویل کارت ثبت می‌شود');
  });

  await test.step('the card is handed out; the report counts the fee and the charity share', async () => {
    const id = await sql(`select id from memberships where user_id = ${await userId(MEMBER)}`);
    await admin.pg.goto(`/admin/members?status=approved&id=${id}`);
    await admin.pg.getByLabel('کارت عضویت (UID کارت RFID)').fill('04:a1:b2:c3');
    await admin.pg.getByRole('button', { name: 'ثبت کارت' }).click();
    await expectSql(`select card_uid from memberships where id = ${id}`, '04A1B2C3');
    await admin.pg.reload();
    await expect(admin.pg.getByText(/^۵۰.۰۰۰ تومان$/).first()).toBeVisible(); // 20% of 250,000
    await pg.goto('/account/membership');
    await expect(pg.getByTestId('membership-chip')).toContainText('ثبت شد (برای ورود به دفتر انجمن)');
  });
  await ctx.close();
  await admin.ctx.close();
});

test('an article for the publication: sent, sent back for revision, a new version', async ({ browser }) => {
  test.setTimeout(120_000);
  const { ctx, pg } = await session(browser, AUTHOR);
  await pg.goto('/publications');
  await pg.getByRole('link', { name: 'ارسال مقاله برای نشریه' }).click();
  await pg.waitForURL(/\/account\/articles$/);
  await pg.getByRole('button', { name: 'ارسال اولین مقاله' }).click();
  const dlg = pg.getByRole('dialog');
  await dlg.getByLabel(/^عنوان مقاله/).fill('مروری بر سامانه‌های پیشنهاددهنده');
  await dlg.getByLabel(/^نویسندگان/).fill('کیان آزمون');
  await dlg.getByRole('button', { name: 'ارسال مقاله' }).click();
  await expect(dlg.getByText('چکیده باید دست‌کم ۵۰ حرف باشد')).toBeVisible();
  await dlg.getByLabel(/^چکیده/).fill('این مقاله روش‌های پالایش مشارکتی و محتوایی را در سامانه‌های پیشنهاددهنده بررسی و مقایسه می‌کند.');
  await dlg.locator('input[type=file]').setInputFiles(media('card.pdf'));
  await expect(dlg.getByText('card.pdf')).toBeVisible();
  await dlg.getByRole('button', { name: 'ارسال مقاله' }).click();
  await expect(pg.getByText('دریافت شد').first()).toBeVisible();

  const editor = await session(browser, SUPER_ADMIN);
  await editor.pg.goto('/admin/articles');
  await expect(editor.pg.getByRole('heading', { name: 'مروری بر سامانه‌های پیشنهاددهنده' })).toBeVisible();
  await editor.pg.getByRole('button', { name: 'درخواست اصلاح' }).click();
  await expect(editor.pg.getByText('برای اصلاح یا رد، توضیحی برای نویسنده بنویس')).toBeVisible();
  await editor.pg.getByLabel('یادداشت برای نویسنده').fill('منابع را کامل کنید.');
  await editor.pg.getByRole('button', { name: 'درخواست اصلاح' }).click();
  await expectSql(`select status from article_submissions where user_id = ${await userId(AUTHOR)}`, 'revision');

  await pg.reload();
  await expect(pg.getByText('منابع را کامل کنید.')).toBeVisible();
  await pg.getByRole('button', { name: 'ارسال نسخهٔ اصلاح‌شده' }).click();
  await pg.getByRole('dialog').locator('input[type=file]').setInputFiles(media('issue.pdf'));
  await pg.getByRole('dialog').getByRole('button', { name: 'ارسال نسخهٔ جدید' }).click();
  await expectSql(`select status, file_name from article_submissions where user_id = ${await userId(AUTHOR)}`, 'received|issue.pdf');
  await ctx.close();
  await editor.ctx.close();
});

test('elections switched off: no trace on the site, back on again', async ({ browser }) => {
  const admin = await session(browser, SUPER_ADMIN);
  await admin.pg.goto('/admin/elections');
  const sw = admin.pg.getByRole('switch', { name: 'نمایش انتخابات در سایت' });
  await expect(sw).toBeChecked();
  await sw.uncheck();
  await expectSql("select value_fa from site_settings where setting_key = 'elections.enabled'", 'false');
  await revalidate('site', 'elections', 'team');

  const { ctx, pg } = await session(browser, MEMBER);
  await pg.goto('/');
  await expect(pg.locator('header a[href="/elections"]')).toHaveCount(0);
  await expect(pg.locator('footer a[href^="/elections"]')).toHaveCount(0);
  await expect(pg.getByText('حق رأی', { exact: true })).toHaveCount(0);
  const gone = await pg.goto('/elections');
  expect(gone?.status()).toBe(404);
  expect(await pg.title()).not.toContain('انتخابات');
  // not a word, not a link, not in what crawlers read (title, meta tags, structured data), on every page a visitor or member sees;
  // news posts are what the branch wrote (the demo data has «نتایج انتخابات…») and stay as written
  for (const path of ['/', '/about', '/terms', '/privacy', '/account', '/account/membership', '/account/profile', '/en', '/en/about', '/en/terms', '/en/privacy']) {
    await pg.goto(path);
    await expect(pg.locator('a[href*="/elections"]'), path).toHaveCount(0);
    const read = await pg.evaluate(() => {
      document.querySelectorAll('a[href*="/news/"]').forEach((a) => a.remove());
      return [
        document.body.innerText,
        document.title,
        ...[...document.querySelectorAll('meta[content]')].map((m) => m.getAttribute('content')),
        ...[...document.querySelectorAll('script[type="application/ld+json"]')].map((x) => x.textContent),
      ].join('\n');
    });
    expect(read, path).not.toContain('انتخابات');
    expect(read, path).not.toMatch(/\belections?\b/i);
  }
  for (const path of ['/sitemap.xml', '/llms.txt']) {
    // minus the recent news it lists (see above)
    const body = (await (await pg.request.get(path)).text())
      .split('\n')
      .filter((l) => path !== '/llms.txt' || !l.includes('/news/'))
      .join('\n');
    expect(body, path).not.toContain('/elections');
    expect(body, path).not.toContain('انتخابات');
  }

  await sw.check();
  await expectSql("select value_fa from site_settings where setting_key = 'elections.enabled'", 'true');
  await revalidate('site', 'elections', 'team');
  await pg.goto('/');
  await expect(pg.locator('header a[href="/elections"]').first()).toBeAttached();
  await pg.goto('/about');
  await expect(pg.locator('#council a[href="/elections"]')).toBeAttached();
  await ctx.close();
  await admin.ctx.close();
});
