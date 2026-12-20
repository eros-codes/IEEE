import { expect, test } from '@playwright/test';
import { expectSql, sql } from '../support/db';
import { BASE, L, guest, nationalCode, session, takeErrors } from '../support/helpers';

test('contact form: validation, hidden honeypot, Persian digits, sent', async ({ browser }) => {
  const { ctx, pg } = await guest(browser);
  await pg.goto('/contact');
  await pg.getByRole('button', { name: 'ارسال پیام' }).click();
  await expect(pg.getByText('نام خود را وارد کنید').first()).toBeVisible();
  await expect(pg.getByText('برای دریافت پاسخ، ایمیل یا شمارهٔ موبایل لازم است').first()).toBeVisible();
  await expect(pg.getByText('دست‌کم ۱۰ حرف بنویسید').first()).toBeVisible();
  const trap = pg.locator('input[name=website]');
  expect(await trap.getAttribute('tabindex')).toBe('-1');
  const hidden = await pg.evaluate(() => {
    const r = document.querySelector('input[name=website]')!.parentElement!.parentElement!.getBoundingClientRect();
    return r.width <= 1 && r.height <= 1;
  });
  expect(hidden || ((await trap.boundingBox())?.width ?? 0) <= 1, 'the honeypot is not visible').toBe(true);
  await pg.getByLabel('نام و نام خانوادگی').fill('تست تماس');
  await pg.getByLabel('شمارهٔ موبایل').fill('0912');
  await pg.getByLabel(/^پیام\s*\*?$/).fill('سلام؛ گواهی کارگاه KiCad من هنوز صادر نشده.');
  await pg.getByRole('button', { name: 'ارسال پیام' }).click();
  await expect(pg.getByText('شمارهٔ موبایل معتبر نیست').first()).toBeVisible();
  await pg.getByLabel('شمارهٔ موبایل').fill('۰۹۱۲۱۲۳۴۵۶۷');
  await pg.getByLabel('موضوع').selectOption('گواهی و استعلام');
  await pg.getByRole('button', { name: 'ارسال پیام' }).click();
  await expect(pg.getByRole('heading', { name: 'پیام شما دریافت شد' })).toBeVisible();
  await expect(pg.getByText(/MSG-/)).toBeVisible();
  await expectSql("select message_type, subject, phone from contact_messages where full_name='تست تماس'", 'contact|گواهی و استعلام|09121234567');
  await pg.locator('details summary').first().click();
  await expect(pg.getByRole('link', { name: 'صفحهٔ استعلام' })).toBeVisible();

  await pg.goto('/partnership');
  await pg.getByRole('link', { name: 'درخواست بستهٔ طلایی' }).click();
  await expect(pg.getByRole('radio', { name: 'طلایی' })).toHaveAttribute('aria-checked', 'true');
  await pg.getByLabel('نام سازمان یا شرکت').fill('شرکت نمونه');
  await pg.getByLabel('نام رابط').fill('تست همکاری');
  await pg.getByLabel('ایمیل').fill('sponsor@example.com');
  await pg.getByLabel('توضیحات').fill('برای همایش AI در سیستم‌های قدرت غرفه می‌خوایم.');
  await pg.getByRole('button', { name: 'ارسال درخواست' }).click();
  await expect(pg.getByRole('heading', { name: 'درخواست شما دریافت شد' })).toBeVisible();
  await expectSql("select message_type, organization, subject from contact_messages where full_name='تست همکاری'", 'partnership|شرکت نمونه|بستهٔ طلایی');
  await ctx.close();
});

test('gallery viewer: keys, shareable photo link, event link', async ({ browser }) => {
  const { ctx, pg } = await guest(browser);
  await pg.goto('/gallery');
  await pg.getByRole('link', { name: /IEEE Day 2026/ }).click();
  await pg.waitForURL(/\/gallery\/ieee-day-2026/);
  await expect(pg.getByRole('link', { name: 'صفحهٔ رویداد' })).toBeVisible();
  await pg.getByRole('button', { name: /نمایش عکس ۱/ }).click();
  const dlg = pg.locator('dialog[open]');
  await expect(dlg.getByText('۱ از ۹')).toBeVisible();
  await expect(dlg.getByText('نمایشگاه پروژه‌های دانشجویی')).toBeVisible();
  await pg.keyboard.press('ArrowLeft'); // RTL: left is «next»
  await expect(dlg.getByText('۲ از ۹')).toBeVisible();
  expect(pg.url()).toContain('?photo=');
  const shared = pg.url();
  await pg.keyboard.press('ArrowRight');
  await pg.keyboard.press('ArrowRight');
  await expect(dlg.getByText('۹ از ۹')).toBeVisible(); // wraps around
  await pg.keyboard.press('Escape');
  await expect(pg.locator('dialog[open]')).toHaveCount(0);
  expect(pg.url()).not.toContain('photo=');
  await pg.goto(shared);
  await expect(pg.locator('dialog[open]').getByText('۲ از ۹')).toBeVisible();
  await ctx.close();
});

test('publications: counted download, archive, prev/next, counted podcast play, speed', async ({ browser }) => {
  const { ctx, pg } = await guest(browser);
  const downloads = async () => Number(await sql("select download_count from publication_issues where slug='voltage-12'"));
  const before = await downloads();
  const r = await pg.request.get(BASE + '/api/issues/voltage-12/download', { maxRedirects: 0 });
  expect(r.status()).toBe(302);
  expect(r.headers()['location']).toMatch(/voltage-12\.pdf$/);
  expect(await downloads()).toBe(before + 1);
  await pg.goto('/publications');
  expect(await pg.getByRole('link', { name: 'دانلود PDF' }).first().getAttribute('href')).toBe('/api/issues/voltage-12/download');
  await pg.getByRole('link', { name: 'همهٔ شماره‌ها' }).first().click();
  await pg.waitForURL(/\/publications\/voltage$/);
  await pg.getByRole('link', { name: /هوش مصنوعی روی لبه/ }).click();
  await pg.waitForURL(/\/publications\/voltage\/voltage-11/);
  await expect(pg.getByRole('link', { name: 'شمارهٔ ۱۲' })).toBeVisible();
  await expect(pg.getByRole('link', { name: 'شمارهٔ ۱۰' })).toBeVisible();
  await pg.goto('/publications/jaryan/voltage-12'); // an issue under the podcast's address
  await expect(pg.getByText('مدار این‌جا قطع است!').first()).toBeVisible();
  const plays = async () => Number(await sql("select play_count from podcast_episodes where slug='jaryan-7'"));
  const p0 = await plays();
  await pg.goto('/publications/jaryan/jaryan-7');
  await pg.getByRole('button', { name: /پخش «/ }).click();
  await expect.poll(plays).toBe(p0 + 1);
  await pg.getByRole('button', { name: /سرعت پخش/ }).click();
  await expect(pg.getByRole('button', { name: /سرعت پخش: ۱٫?۲۵|سرعت پخش: ۱.۲۵/ })).toBeVisible();
  expect((await pg.locator('script[type="application/ld+json"]').allTextContents()).join('\n')).toContain('PodcastEpisode'); // breadcrumbs have their own block
  await ctx.close();
});

test('elections for a guest; last term results; search; 404', async ({ browser }) => {
  const { ctx, pg } = await guest(browser);
  await pg.goto('/elections');
  await pg.getByRole('link', { name: /انتخابات شورای مرکزی دورهٔ ششم/ }).click();
  await pg.waitForURL(/\/elections\/council-6/);
  await expect(pg.getByRole('heading', { name: 'برای رأی دادن وارد شو' })).toBeVisible();
  await expect(pg.getByRole('heading', { name: 'نامزدها (۷)' })).toBeVisible();
  await expect(pg.locator('input[type=checkbox]')).toHaveCount(0);
  await pg.goto('/elections/council-5');
  await expect(pg.getByText('۵ نفر رأی دادند.').first()).toBeVisible();
  await expect(pg.locator('li', { hasText: 'علی رضایی' }).getByText('عضو شورا')).toBeVisible();
  await expect(pg.locator('li', { hasText: 'رضا احمدی' }).getByText('عضو شورا')).toHaveCount(0);

  await pg.goto('/search?q=ولتاژ');
  await expect(pg.getByRole('link', { name: /نشریه \(/ }).first()).toBeVisible();
  await pg.goto('/search?q=IEEE&type=albums');
  await expect(pg.locator('mark').first()).toHaveText('IEEE');
  await expect(pg.getByRole('link', { name: /IEEE Day 2026/ }).first()).toHaveAttribute('href', '/gallery/ieee-day-2026');
  await pg.goto('/search?q=a');
  await expect(pg.getByText('دست‌کم ۲ حرف وارد کنید.').first()).toBeVisible();
  const r = await pg.goto('/no-such-page');
  expect(r!.status()).toBe(404);
  await expect(pg.getByRole('heading', { name: 'مدار این‌جا قطع است!' })).toBeVisible();
  await ctx.close();
});

test('elections: a non-member is sent to membership; a member votes once', async ({ browser }) => {
  {
    const { ctx, pg } = await session(browser, '09900000006');
    await pg.goto('/elections/council-6');
    await expect(pg.getByRole('heading', { name: 'فقط اعضای تأییدشده' })).toBeVisible();
    await expect(pg.getByRole('link', { name: 'درخواست عضویت' })).toHaveAttribute('href', '/account/membership');
    await ctx.close();
  }
  const { ctx, pg } = await session(browser, '09900000007');
  await pg.goto('/elections/council-6');
  await expect(pg.locator('input[type=checkbox]')).toHaveCount(7);
  await expect(pg.getByRole('button', { name: 'ثبت رأی' })).toBeDisabled();
  const pick = (name: string) => pg.locator('label', { has: pg.getByRole('checkbox', { name }) }).click();
  await pick('امیر کاظمی');
  await pick('مریم نوری');
  await expect(pg.getByRole('checkbox', { name: 'امیر کاظمی' })).toBeChecked();
  await expect(pg.getByText('۲ از ۵ نفر انتخاب شده').first()).toBeVisible();
  await pick('مریم نوری');
  await expect(pg.getByRole('checkbox', { name: 'مریم نوری' })).not.toBeChecked();
  await pick('سارا اکبری');
  // keyboard: Space on the focused box toggles it
  await pg.getByRole('checkbox', { name: 'حسین مرادی' }).focus();
  await pg.keyboard.press('Space');
  await expect(pg.getByRole('checkbox', { name: 'حسین مرادی' })).toBeChecked();
  await pg.keyboard.press('Space');
  await expect(pg.getByRole('checkbox', { name: 'حسین مرادی' })).not.toBeChecked();
  await pg.getByRole('button', { name: 'ثبت رأی' }).click();
  const dlg = pg.getByRole('dialog');
  await expect(dlg.getByText('سارا اکبری')).toBeVisible();
  await expect(dlg.getByText('مریم نوری')).toHaveCount(0);
  await dlg.getByRole('button', { name: 'ثبت رأی' }).click();
  await expect(pg.getByRole('heading', { name: 'رأی شما ثبت شد' })).toBeVisible();
  await expect(pg.locator('input[type=checkbox]')).toHaveCount(0);
  const council6 = "(select id from elections where slug='council-6')";
  await expectSql(`select count(*) from election_voters where election_id=${council6}`, '1');
  await expectSql(`select count(*) from election_votes where election_id=${council6}`, '2');
  await pg.reload();
  await expect(pg.getByRole('heading', { name: 'رأی شما ثبت شد' })).toBeVisible();
  // a second vote straight through the API is refused too
  const cand = await sql(`select id from election_candidates where election_id=${council6} and status='approved' order by id limit 1`);
  const again = await pg.evaluate(async (id) => {
    const csrf = document.cookie.match(/(?:^|; )(?:__Host-)?csrf_token=([^;]+)/)?.[1] ?? '';
    const r = await fetch('/api/elections/council-6/vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': decodeURIComponent(csrf) },
      body: JSON.stringify({ candidateIds: [id] }),
    });
    return r.status;
  }, cand);
  expect([403, 409]).toContain(again);
  await expectSql(`select count(*) from election_votes where election_id=${council6}`, '2');
  await ctx.close();
});

test('membership: request (with the identity and residence sign-up skipped), validation, rejected with a reason, apply again, approved', async ({ browser }) => {
  const { ctx, pg } = await session(browser, '09900000005');
  const member = "(select id from users where phone='09900000005')";
  await pg.goto('/account/membership');
  await expect(pg.getByRole('heading', { name: 'درخواست عضویت در IEEE دانشگاه تبریز' })).toBeVisible();
  await expect(pg.getByRole('group', { name: 'اطلاعاتی که تنها برای عضویت لازم است' })).toBeVisible();
  await pg.getByRole('button', { name: 'ارسال درخواست' }).click();
  await expect(pg.getByText('دست‌کم یکی را انتخاب کنید').first()).toBeVisible();
  await expect(pg.getByText('برای ارسال درخواست، پذیرش اساسنامه الزامی است').first()).toBeVisible();
  await expect(pg.getByText('کد ملی معتبر نیست').first()).toBeVisible();
  // what only membership asks for
  await L(pg, 'کد ملی').fill(nationalCode('009' + String(Date.now()).slice(-6)));
  await L(pg, 'روز').selectOption('12');
  await L(pg, 'ماه').selectOption('4');
  await L(pg, 'سال').selectOption('1383');
  const pr = L(pg, 'استان محل سکونت');
  await expect.poll(() => pr.locator('option').count()).toBeGreaterThan(2);
  await pr.selectOption({ label: 'آذربایجان شرقی' });
  await expect(L(pg, 'شهر').locator('option', { hasText: 'تبریز' })).toHaveCount(1);
  await L(pg, 'شهر').selectOption({ label: 'تبریز' });
  await pg.getByRole('radio', { name: 'غیربومی' }).click();
  await pg.getByRole('radio', { name: 'فجر' }).click();
  await L(pg, 'کد پستی یا کد صندوق پستی').fill('5166612345');
  await pg.getByRole('button', { name: 'رباتیک' }).click();
  await pg.getByRole('button', { name: 'هوش مصنوعی' }).click();
  await expect(pg.getByRole('button', { name: 'رباتیک' })).toHaveAttribute('aria-pressed', 'true');
  await pg.getByLabel('شمارهٔ عضویت IEEE جهانی').fill('abc');
  await pg.getByRole('checkbox', { name: /اساسنامه/ }).check();
  await pg.getByRole('button', { name: 'ارسال درخواست' }).click();
  await expect(pg.getByText('شمارهٔ عضویت IEEE تنها شامل عدد است').first()).toBeVisible();
  await pg.getByLabel('شمارهٔ عضویت IEEE جهانی').fill('۹۸۷۶۵۴۳۲');
  await pg.getByRole('button', { name: 'ارسال درخواست' }).click();
  await expect(pg.getByRole('heading', { name: 'درخواست شما ثبت شد' })).toBeVisible();
  await expect(pg.getByText('حوزه‌های علاقه: رباتیک، هوش مصنوعی').first()).toBeVisible();
  await expectSql(`select birth_date::text, national_code_hash is not null from users where id=${member}`, '2004-07-02|t');
  await expectSql(`select count(*) from user_residence where user_id=${member}`, '1');
  await expectSql(`select status, interests, ieee_member_number from memberships where user_id=${member}`, 'pending|رباتیک,هوش مصنوعی|98765432');
  await sql(`update memberships set status='rejected', admin_note='شمارهٔ دانشجویی با کارت نمی‌خونه', reviewed_at=now() where user_id=${member}`);
  await pg.reload();
  await expect(pg.getByText('دلیل: شمارهٔ دانشجویی با کارت نمی‌خونه').first()).toBeVisible();
  // given once: not asked again
  await expect(pg.getByRole('group', { name: 'اطلاعاتی که تنها برای عضویت لازم است' })).toHaveCount(0);
  await expect(pg.getByRole('button', { name: 'رباتیک' })).toHaveAttribute('aria-pressed', 'true');
  await pg.getByRole('checkbox', { name: /اساسنامه/ }).check();
  await pg.getByRole('button', { name: 'ارسال درخواست' }).click();
  await expect(pg.getByRole('heading', { name: 'درخواست شما ثبت شد' })).toBeVisible();
  await sql(`update memberships set status='approved', reviewed_at=now() where user_id=${member}`);
  await pg.reload();
  await expect(pg.getByRole('heading', { name: 'عضو IEEE دانشگاه تبریز هستی' })).toBeVisible();
  await ctx.close();
});

test.afterAll(() => expect(takeErrors()).toEqual([]));
