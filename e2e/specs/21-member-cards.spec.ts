import { createHmac } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectSql, sql, userId } from '../support/db';
import { register } from '../support/fixtures';
import { apiEnv } from '../support/env';
import { guest, media, session, takeErrors } from '../support/helpers';
import { SUPER_ADMIN } from '../support/env';

/**
 * Printed membership cards end to end: the card settings, the member's photo (rejected with a reason, sent again,
 * approved), the preview, issuing, the print files, the member's digital copy, the QR's check page (public and for
 * staff), and revoking.
 */
const MEMBER = '09390000211';
let mid = '';
const sig = (serial: string) => createHmac('sha256', Buffer.from(apiEnv().PII_KEY!, 'base64')).update(`membership-card:${serial}`).digest('base64url').slice(0, 10);

test.beforeAll(async () => {
  if ((await sql('select count(*) from users where phone=$1', [MEMBER])) === '0') await (await register(MEMBER, 'شیوا', 'کارت‌دار', `u${MEMBER}@example.com`)).dispose();
  const u = await userId(MEMBER);
  await sql(`delete from memberships where user_id = ${u}`); // a clean start when the spec runs again
  mid = await sql(`insert into memberships (user_id, status, terms_accepted_at, reviewed_at) values (${u}, 'approved', now(), now()) returning id`);
});

test.afterAll(() => expect(takeErrors().filter((e) => !/status of (400|404|409)/.test(e))).toEqual([]));

test('cards: settings, the photo, issuing, printing, the QR, revoking', async ({ browser }) => {
  test.setTimeout(240_000);
  const admin = await session(browser, SUPER_ADMIN);
  const pg = admin.pg;
  const member = await session(browser, MEMBER);

  await test.step('admin: issuing is closed until the domain and the validity date are set', async () => {
    await pg.goto('/admin/cards');
    await expect(pg.getByRole('heading', { name: 'کارت‌های عضویت' })).toBeVisible();
    const box = pg.locator('section[aria-labelledby="card-settings-h"]');
    await expect(box.getByText(/صدور کارت فعلاً بسته است/)).toBeVisible();
    await box.getByLabel('دامنهٔ سایت').fill('not a domain');
    await box.getByLabel('روز').selectOption('31');
    await box.getByLabel('ماه').selectOption({ label: 'شهریور' });
    await box.getByLabel('سال').selectOption({ index: 2 }); // next year
    await box.getByRole('button', { name: 'ذخیرهٔ تنظیمات کارت' }).click();
    await expect(box.getByText('دامنه را مثل ieee.tabrizu.ac.ir بنویسید (بدون http و مسیر)')).toBeVisible();
    await box.getByLabel('دامنهٔ سایت').fill('https://IEEE.Tabriz-Test.ir/');
    await box.getByRole('button', { name: 'ذخیرهٔ تنظیمات کارت' }).click();
    await expect(pg.getByText('تنظیمات کارت ذخیره شد').first()).toBeVisible();
    await expect(box.getByText(/صدور کارت فعلاً بسته است/)).toHaveCount(0);
    await expectSql(`select value_fa from site_settings where setting_key = 'card.domain'`, 'ieee.tabriz-test.ir');
  });

  await test.step('member: sends a photo for the card', async () => {
    await member.pg.goto('/account/membership');
    const box = member.pg.getByTestId('my-card');
    await expect(box.getByText(/یک عکس پرسنلی ارسال کنید/)).toBeVisible();
    await box.locator('input[type=file]').setInputFiles(media('p1.jpg'));
    await expect(member.pg.getByText('عکس ارسال شد؛ پس از تأیید، کارت شما صادر می‌شود').first()).toBeVisible();
    await expect(box.getByText('منتظر بررسی')).toBeVisible();
    await expect(box.getByRole('img', { name: 'عکس کارت من' })).toBeVisible();
  });

  await test.step('admin: rejects it with a reason; the member sees why and sends another; approved', async () => {
    await pg.goto(`/admin/cards?view=photos&id=${mid}`);
    const d = pg.getByRole('complementary', { name: 'کارت شیوا کارت‌دار' });
    await expect(d.getByRole('img', { name: 'عکس کارت شیوا کارت‌دار' })).toBeVisible();
    await d.getByRole('button', { name: 'رد عکس' }).click();
    await expect(d.getByText('دلیل رد عکس رو بنویس؛ به عضو نشون داده می‌شه')).toBeVisible();
    await d.getByLabel('دلیل رد (اگه رد می‌کنی)').fill('پس‌زمینه باید روشن باشد');
    await d.getByRole('button', { name: 'رد عکس' }).click();
    await expect(pg.getByText('عکس رد شد و دلیلش به عضو نشون داده می‌شه').first()).toBeVisible();

    await member.pg.reload();
    const box = member.pg.getByTestId('my-card');
    await expect(box.getByText('دلیل: پس‌زمینه باید روشن باشد. لطفاً عکس دیگری ارسال کنید.')).toBeVisible();
    await box.locator('input[type=file]').setInputFiles(media('p2.jpg'));
    await expect(box.getByText('منتظر بررسی')).toBeVisible();

    await pg.goto(`/admin/cards?view=photos&id=${mid}`);
    await d.getByRole('button', { name: 'تأیید عکس' }).click();
    await expect(pg.getByText('عکس تأیید شد').first()).toBeVisible();
    await expectSql(`select card_photo_status from memberships where id = ${mid}`, 'approved');
  });

  let serial = '';
  await test.step('admin: the preview, then issuing the card', async () => {
    await pg.goto(`/admin/cards?id=${mid}`);
    // from a tab with rows to the issued cards on a slow connection: the rows of one tab have another shape than the
    // other's, and drawing them there took the whole page down
    await expect(pg.locator('tbody tr').first()).toBeVisible();
    await pg.route('**/api/admin/cards?view=issued*', async (r) => {
      await new Promise((ok) => setTimeout(ok, 800));
      await r.continue();
    });
    const loaded = pg.waitForResponse(/\/api\/admin\/cards\?view=issued/);
    await pg.getByRole('tab', { name: /^کارت‌های صادرشده/ }).click();
    await loaded;
    await expect(pg.getByRole('heading', { name: 'کارت‌های عضویت' })).toBeVisible();
    await expect(pg.getByRole('tab', { name: /^کارت‌های صادرشده/ })).toHaveAttribute('aria-selected', 'true');
    await pg.unroute('**/api/admin/cards?view=issued*');
    await pg.goto(`/admin/cards?id=${mid}`);
    const d = pg.getByRole('complementary', { name: 'کارت شیوا کارت‌دار' });
    await expect(d.getByRole('img', { name: 'روی کارت (نمونه)' })).toBeVisible();
    await expect(d.getByRole('img', { name: 'پشت کارت (نمونه)' })).toBeVisible();
    await d.getByRole('button', { name: 'صدور کارت' }).click();
    await expect(pg.getByText(/کارت BU-\d{5} برای شیوا کارت‌دار صادر شد/).first()).toBeVisible();
    serial = await sql(`select serial from membership_cards where membership_id = ${mid} and status = 'active'`);
    expect(serial).toMatch(/^BU-\d{5}$/);
  });

  await test.step('admin: the issued card, a print file, a ZIP of several', async () => {
    await pg.goto('/admin/cards?view=issued');
    const row = pg.locator('tbody tr').filter({ hasText: serial });
    await expect(row).toContainText('به‌روز');
    await row.click();
    const d = pg.getByRole('complementary', { name: `کارت ${serial}` });
    await expect(d.getByRole('img', { name: 'روی کارت' })).toBeVisible();
    const one = pg.waitForEvent('download');
    await d.getByRole('button', { name: 'روی کارت (PNG)' }).click();
    expect((await one).suggestedFilename()).toBe(`${serial}-front.png`);
    await row.getByRole('checkbox', { name: `انتخاب ${serial}` }).check();
    const zip = pg.waitForEvent('download');
    await pg.getByRole('button', { name: /فایل چاپ/ }).click();
    expect((await zip).suggestedFilename()).toBe('membership-cards.zip');
  });

  await test.step('member: the digital copy of the card', async () => {
    await member.pg.reload();
    const box = member.pg.getByTestId('my-card');
    await expect(box.getByText(serial)).toBeVisible();
    await expect(box.getByRole('img', { name: 'روی کارت عضویت' })).toBeVisible();
    await expect(box.getByRole('img', { name: 'پشت کارت عضویت' })).toBeVisible();
  });

  await test.step('the QR: valid for anyone; staff see the photo; a made-up link is not', async () => {
    const g = await guest(browser);
    await g.pg.goto(`/c/${serial}/${sig(serial)}`);
    const card = g.pg.getByTestId('card-check');
    await expect(card.getByRole('heading', { name: 'کارت عضویت معتبر است' })).toBeVisible();
    await expect(card).toContainText('شیوا کارت‌دار');
    await expect(card.getByRole('img')).toHaveCount(0); // no photo for the public
    await g.pg.goto(`/c/${serial}/AAAAAAAAAA`);
    await expect(g.pg.getByRole('heading', { name: 'این کارت در سامانهٔ انجمن ثبت نشده' })).toBeVisible();
    await g.ctx.close();
    await pg.goto(`/c/${serial}/${sig(serial)}`);
    await expect(pg.getByRole('img', { name: 'عکس روی کارت شیوا کارت‌دار' })).toBeVisible();
    await expect(pg.getByRole('link', { name: 'پروندهٔ عضو در پنل' })).toBeVisible();
  });

  await test.step('admin: revoking; the QR then says so', async () => {
    await pg.goto('/admin/cards?view=issued');
    await pg.locator('tbody tr').filter({ hasText: serial }).click();
    await pg.getByRole('button', { name: 'باطل کردن کارت' }).click();
    const dlg = pg.getByRole('dialog');
    await dlg.getByRole('button', { name: 'باطل شود' }).click();
    await expect(dlg.getByText('دلیل باطل کردن رو بنویس')).toBeVisible();
    await dlg.getByLabel('دلیل').fill('کارت گم شده');
    await dlg.getByRole('button', { name: 'باطل شود' }).click();
    await expect(pg.getByText(`کارت ${serial} باطل شد`).first()).toBeVisible();
    await expectSql(`select status, revoke_reason from membership_cards where serial = '${serial}'`, 'revoked|کارت گم شده');
    await pg.goto(`/c/${serial}/${sig(serial)}`);
    await expect(pg.getByRole('heading', { name: 'این کارت باطل شده' })).toBeVisible();
    await expect(pg.getByText('کارت گم شده')).toBeVisible();
  });

  await member.ctx.close();
  await admin.ctx.close();
});
