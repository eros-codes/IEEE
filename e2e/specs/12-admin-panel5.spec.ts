import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { eventId, expectSql, sql, userId } from '../support/db';
import { RUN } from '../support/env';
import { BASE, LA as L, apiLogSince, faDigits, logPos, session, takeErrors } from '../support/helpers';

const ADMIN = '09120000000';
const STAFF = '09900000001';
const TAG = String(Date.now()).slice(-6);

async function publicPage(path: string) {
  const r = await fetch(BASE + path);
  return { status: r.status, html: await r.text() };
}
/** The API from the page, as the signed-in admin. */
const api = (pg: Page, method: string, path: string, body?: unknown) =>
  pg.evaluate(
    async ([m, p, b]) => {
      const c = decodeURIComponent(document.cookie.match(/(?:^|; )(?:__Host-)?csrf_token=([^;]+)/)?.[1] ?? '');
      const r = await fetch('/api' + p, { method: m, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: b ? JSON.stringify(b) : undefined });
      let j: any = null;
      try {
        j = await r.json();
      } catch {
        /* empty */
      }
      return [r.status, j] as [number, any];
    },
    [method, path, body] as const,
  );

test('inbox, certificates, template, settings, links, reference data, security, audit log', async ({ browser }) => {
  test.setTimeout(300_000);
  const { ctx, pg } = await session(browser, ADMIN);
  const toast = (t: string) => expect(pg.getByText(t).first()).toBeVisible();
  const adminId = await userId(ADMIN);
  let M1 = '';
  let M2 = '';

  await test.step('inbox: messages from the public form; type filter and search', async () => {
    await pg.goto('/contact');
    for (const body of [
      {
        messageType: 'partnership',
        fullName: `پیام آزمون شرکت ${TAG}`,
        organization: 'شرکت آزمون',
        email: 'sponsor@example.com',
        subject: `حمایت آزمون ${TAG}`,
        message: 'سلام، می‌خوایم حامی رویداد بعدی باشیم.',
      },
      { messageType: 'contact', fullName: `پیام آزمون بی‌ایمیل ${TAG}`, phone: '09121112233', subject: `سؤال آزمون ${TAG}`, message: 'سلام، چطور عضو بشم؟ ممنون.' },
    ]) {
      expect((await api(pg, 'POST', '/contact', body))[0]).toBe(201);
    }
    M1 = await sql(`select id from contact_messages where full_name='پیام آزمون شرکت ${TAG}'`);
    M2 = await sql(`select id from contact_messages where full_name='پیام آزمون بی‌ایمیل ${TAG}'`);
    await pg.goto('/admin/messages');
    const nav = pg.getByRole('navigation', { name: 'بخش‌های پنل' });
    await expect(nav.getByRole('link', { name: /پیام‌ها/ })).toContainText(faDigits(await sql("select count(*) from contact_messages where status='new'")));
    await pg.getByLabel('نوع پیام').selectOption('partnership');
    await expect(pg.getByRole('link', { name: new RegExp(`حمایت آزمون ${TAG}`) })).toBeVisible();
    await expect(pg.getByRole('link', { name: new RegExp(`سؤال آزمون ${TAG}`) })).toHaveCount(0);
    await pg.getByLabel('نوع پیام').selectOption('');
    await pg.getByLabel('جستجو در پیام‌ها').fill(`سؤال آزمون ${TAG}`);
    await expect(pg.locator('ul[aria-label="فهرست پیام‌ها"] li')).toHaveCount(1);
  });

  await test.step('inbox: no e-mail → a note only; close', async () => {
    await pg.getByRole('link', { name: new RegExp(`سؤال آزمون ${TAG}`) }).click();
    await expect(pg).toHaveURL(new RegExp(`id=${M2}`));
    const det = pg.locator('article');
    await expect(det.getByRole('button', { name: 'پاسخ ایمیلی' })).toBeDisabled();
    await expect(det.getByText('فرستنده ایمیل نداده')).toBeVisible();
    await det.getByRole('button', { name: 'ثبت یادداشت' }).click();
    await expect(det.getByText('متن یادداشت رو بنویس')).toBeVisible();
    await det.getByLabel('متن یادداشت').fill('تماس گرفتم، راهنمایی شد.');
    await det.getByRole('button', { name: 'ثبت یادداشت' }).click();
    await toast('یادداشت ثبت شد');
    await expect(det.getByText('تماس گرفتم، راهنمایی شد.')).toBeVisible();
    await expectSql(`select status, (select count(*) from contact_message_replies where message_id=${M2} and kind='note') from contact_messages where id=${M2}`, 'in_progress|1');
    await det.getByRole('button', { name: 'بستن پیام' }).click();
    await toast('پیام بسته شد');
    await expectSql(`select status from contact_messages where id=${M2}`, 'closed');
    await expect(det.getByLabel('وضعیت پیام')).toHaveValue('closed');
  });

  await test.step('inbox: e-mail reply, referral, and what the referred person can see', async () => {
    await pg.getByLabel('جستجو در پیام‌ها').fill(`حمایت آزمون ${TAG}`);
    await pg.getByRole('link', { name: new RegExp(`حمایت آزمون ${TAG}`) }).click();
    let det = pg.locator('article');
    await expect(det.getByText('sponsor@example.com')).toBeVisible();
    const pos = logPos();
    await det.getByLabel('متن پاسخ').fill('ممنون از پیامتون؛ پروپوزال رو براتون می‌فرستیم.');
    await det.getByRole('button', { name: 'ارسال پاسخ' }).click();
    await toast('پاسخ به sponsor@example.com ایمیل شد');
    await expect.poll(() => /to sponsor@example\.com[\s\S]*پروپوزال/.test(apiLogSince(pos)), { message: 'the reply was mailed' }).toBe(true);
    await expectSql(`select sent_at is not null from contact_message_replies where message_id=${M1} and kind='reply'`, 't');
    const staffId = await userId(STAFF);
    await det.getByLabel('ارجاع به').selectOption(staffId);
    await toast('پیام ارجاع شد');
    await expectSql(`select assigned_to from contact_messages where id=${M1}`, staffId);
    const s = await session(browser, STAFF);
    const sapi = (p: string) =>
      s.pg.evaluate(async (p) => {
        const r = await fetch('/api' + p);
        return [r.status, r.ok ? await r.json() : null] as [number, any];
      }, p);
    const [st, d] = await sapi('/admin/messages');
    expect(st).toBe(200);
    expect(
      d.items.map((x: any) => x.id),
      'a referred staff member sees only theirs',
    ).toEqual([M1]);
    expect((await sapi(`/admin/messages/${M2}`))[0]).toBe(404);
    expect((await sapi('/admin/messages/staff'))[0]).toBe(403);
    await s.ctx.close();
    await pg.reload();
    det = pg.locator('article');
    await det.getByLabel('ارجاع به').selectOption('');
    await toast('ارجاع برداشته شد');
    await expectSql(`select assigned_to is null from contact_messages where id=${M1}`, 't');
    await pg.getByRole('button', { name: 'ارجاع‌شده به من' }).click();
    await expect(pg.getByText('پیامی با این فیلترها نیست.').first()).toBeVisible();
  });

  await test.step('certificates: stats, issue one by hand (not twice), PDF, tabs', async () => {
    const ev = await eventId('ai-in-power-systems-1405');
    await sql(`delete from certificates where event_id=${ev}`);
    const waiting = Number(await sql(`select count(*) from event_registrations where event_id=${ev} and status='confirmed'`));
    expect(waiting, 'someone confirmed on the conference').toBeGreaterThan(0);
    await pg.goto('/admin/certificates');
    await expect(pg.locator('li', { hasText: 'گواهی معتبر' })).toBeVisible();
    await L(pg, 'رویداد').selectOption(ev);
    const who = pg.getByLabel('شخص');
    await expect(who.locator('option')).toHaveCount(waiting + 1);
    await who.selectOption({ index: 1 });
    await pg.getByRole('button', { name: 'صدور گواهی' }).click();
    await toast('صادر شد');
    const code = await sql(`select code from certificates where event_id=${ev} and revoked_at is null`);
    expect(code).toMatch(/^TBZ_\d+$/);
    await expectSql(`select cert_type, issued_by from certificates where code='${code}'`, `attendance|${adminId}`);
    await expect(who.locator('option')).toHaveCount(waiting);
    const reg = await sql(`select r.id from event_registrations r join certificates c on c.user_id=r.user_id and c.event_id=r.event_id where c.code='${code}'`);
    const r = await api(pg, 'POST', `/admin/events/${ev}/certificates/one`, { registrationId: reg });
    expect(r[0]).toBe(409);
    expect(r[1].code).toBe('certificate_exists');
    await expect(pg.locator('tbody tr').first()).toContainText(code);
    await expect.poll(() => sql(`select pdf_url is not null from certificates where code='${code}'`), { timeout: 15_000 }).toBe('t');
    await pg.reload();
    await expect(
      pg
        .locator('tbody tr')
        .filter({ hasText: code })
        .getByRole('link', { name: `دانلود PDF ${code}` }),
    ).toBeVisible();
    await pg.getByRole('button', { name: 'پایان دوره', exact: true }).click();
    await expect(pg).toHaveURL(/tab=completion/);
    await expect(pg.locator('tbody tr').filter({ hasText: code })).toHaveCount(0);
  });

  await test.step('certificates: a legacy one by hand and from CSV (report of bad rows), sample file', async () => {
    await pg.goto('/admin/certificates?tab=legacy');
    const leg = pg.locator('section[aria-labelledby="leg-t"]');
    await L(leg, 'کد روی گواهی').fill('tbz-12');
    await leg.getByRole('button', { name: 'ثبت گواهی' }).click();
    await expect(leg.getByText('کد باید مثل TBZ_000042 باشه')).toBeVisible();
    await expect(leg.getByText('نام فارسی یا انگلیسی دارنده')).toBeVisible();
    await L(leg, 'کد روی گواهی').fill(`TST_${TAG}1`);
    await L(leg, 'نام دارنده').fill('دارندهٔ آزمون یک');
    await L(leg, 'عنوان رویداد یا دوره').fill('کارگاه قدیمی آزمون');
    await L(leg, 'تاریخ صدور').fill('1399/05/12');
    await leg.getByRole('button', { name: 'ثبت گواهی' }).click();
    await toast('گواهی قدیمی ثبت شد');
    await expectSql(`select cert_type, issued_at::date from certificates where code='TST_${TAG}1'`, 'legacy|2020-08-02');
    const csv =
      '\uFEFFcode,name_fa,name_en,title_fa,title_en,date\n' +
      `TST_${TAG}2,دارندهٔ آزمون دو,Test Two,"همایش، آزمون",Test Expo,1398/08/15\n` +
      ',دارندهٔ آزمون سه,,همایش سه,,2019-05-01\n' +
      `TST_${TAG}1,دارندهٔ آزمون تکراری,,تکراری,,1399/01/01\n` +
      'BAD,دارندهٔ آزمون بد,,بد,,1399/01/01\n' +
      `TST_${TAG}4,دارندهٔ آزمون چهار,,چهار,,13/99/01\n`;
    const file = join(RUN, 'legacy.csv');
    writeFileSync(file, csv, 'utf8');
    await leg.locator('input[type=file][accept=".csv,text/csv"]').setInputFiles(file);
    const rep = leg.getByRole('status');
    await expect(rep).toContainText('۲ ردیف وارد شد', { timeout: 15_000 });
    await expect(rep).toContainText('۳ ردیف نه');
    await expect(rep).toContainText('این کد قبلاً ثبت شده');
    await expect(rep).toContainText('کد «BAD» درست نیست');
    await expect(rep).toContainText('تاریخ «13/99/01» درست نیست');
    await expectSql(`select title_fa, recipient_name_en from certificates where code='TST_${TAG}2'`, 'همایش، آزمون|Test Two');
    expect(await sql("select count(*) from certificates where recipient_name_fa='دارندهٔ آزمون سه' and code like 'TBZ_%'"), 'an empty code gets the next number').toBe('1');
    const download = pg.waitForEvent('download');
    await leg.getByRole('button', { name: 'دانلود فایل نمونه' }).click();
    expect(readFileSync(await (await download).path(), 'utf8')).toContain('code,name_fa');
  });

  await test.step('certificates: revoke with a reason; the public check says so', async () => {
    await pg.goto(`/admin/certificates?q=TST_${TAG}2`);
    await expect(pg.locator('tbody tr')).toHaveCount(1);
    await pg.getByRole('button', { name: `ابطال TST_${TAG}2` }).click();
    const dlg = pg.getByRole('dialog');
    await dlg.getByRole('button', { name: 'ابطال' }).click();
    await expect(dlg.getByText('دلیل ابطال رو بنویس')).toBeVisible();
    await L(dlg, 'دلیل ابطال').fill('کد اشتباه وارد شده بود');
    await dlg.getByRole('button', { name: 'ابطال' }).click();
    await toast(`گواهی TST_${TAG}2 باطل شد`);
    await expect(pg.locator('tbody tr').first()).toContainText('باطل‌شده');
    await expectSql(`select revoke_reason from certificates where code='TST_${TAG}2'`, 'کد اشتباه وارد شده بود');
    const p = await publicPage(`/certificates/TST_${TAG}2`);
    expect(p.status).toBe(200);
    expect(p.html).toContain('باطل');
    await pg.getByRole('button', { name: 'باطل‌شده' }).click();
    await expect(pg.locator('tbody tr').filter({ hasText: `TST_${TAG}2` })).toHaveCount(1);
  });

  await test.step('certificate template: previews, validation, save, render all again', async () => {
    await pg.goto('/admin/certificates');
    await pg.getByRole('link', { name: 'قالب گواهی' }).click();
    await expect(pg).toHaveURL(/\/admin\/certificates\/template$/);
    await expect(pg.locator('figure img')).toHaveCount(2, { timeout: 20_000 });
    await expect
      .poll(() => pg.evaluate(() => [...document.querySelectorAll('figure img')].every((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 500)))
      .toBe(true);
    await L(pg, 'پیشوند کد').fill('T1_');
    await pg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(pg.getByText('دو تا ده حرف بزرگ انگلیسی').first()).toBeVisible();
    await L(pg, 'پیشوند کد').fill('TBZ_');
    await L(pg, 'Signer name (English)').fill(`Test Signer ${TAG}`);
    await pg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('قالب گواهی ذخیره شد');
    await expectSql("select value_en from site_settings where setting_key='certificate.signer_name'", `Test Signer ${TAG}`);
    expect(JSON.parse(await sql("select value_en from site_settings where setting_key='certificate.colors'")).brand).toBe('#00629B');
    await pg.getByRole('button', { name: 'ساخت دوباره' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'شروع' }).click();
    await toast('در صف ساخت دوباره قرار گرفت');
  });

  await test.step('site settings: validation, save, the private key stays private, the site follows', async () => {
    await pg.goto('/admin/settings');
    await expect(L(pg, 'ایمیل انجمن')).toHaveValue(/@/);
    await expect(pg.getByRole('button', { name: 'ذخیرهٔ تغییرات' })).toBeDisabled();
    await L(pg, 'تلگرام').fill('t.me/x');
    await L(pg, 'تعداد اعضا').fill('۹۰۰');
    await pg.getByRole('button', { name: /ذخیرهٔ تغییرات/ }).click();
    await expect(pg.getByText('نشانی کامل با https://').first()).toBeVisible();
    await L(pg, 'تلگرام').fill(`https://t.me/test_${TAG}`);
    await L(pg, 'ایمیل اطلاع از پیام تازه').fill('notify@example.com');
    await expect(pg.getByRole('button', { name: 'ذخیرهٔ تغییرات (۳)' })).toBeEnabled();
    await pg.getByRole('button', { name: /ذخیرهٔ تغییرات/ }).click();
    await toast('تنظیمات ذخیره شد');
    await expectSql("select value_fa||'|'||value_en from site_settings where setting_key='site.telegram'", `https://t.me/test_${TAG}|https://t.me/test_${TAG}`);
    await expectSql("select value_fa from site_settings where setting_key='home.stat_members'", '900');
    const pub = await publicPage('/api/settings');
    expect(pub.status).toBe(200);
    expect(pub.html).not.toContain('notify_email');
    expect(pub.html).not.toContain('notify@example.com');
    expect(pub.html).toContain(`test_${TAG}`);
    await expect(pg.getByText(/آخرین تغییر: .*مدیر سایت/)).toBeVisible();
    await expect.poll(async () => (await publicPage('/contact')).html.includes(`test_${TAG}`), { timeout: 15_000, message: 'the contact page shows the new channel' }).toBe(true);
  });

  await test.step('useful links: add, move up, delete (both audited)', async () => {
    const A0 = await sql('select max(id) from audit_logs');
    await pg.getByRole('button', { name: 'لینک‌های مفید' }).click();
    await pg.getByRole('button', { name: 'لینک جدید' }).click();
    const dlg = pg.getByRole('dialog');
    await L(dlg, 'عنوان').fill(`لینک آزمون ${TAG}`);
    await L(dlg, 'دسته').selectOption('ieee');
    await L(dlg, 'نشانی').fill('https://example.com/x');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('لینک اضافه شد');
    const rows = pg.locator('h3', { hasText: 'IEEE' }).locator('xpath=..').locator('tbody tr');
    await expect(rows.filter({ hasText: `لینک آزمون ${TAG}` })).toHaveCount(1);
    const n = await rows.count();
    await expect(rows.nth(n - 1)).toContainText(`لینک آزمون ${TAG}`);
    await rows
      .nth(n - 1)
      .getByRole('button', { name: 'بالاتر' })
      .click();
    await expect(rows.nth(n - 2)).toContainText(`لینک آزمون ${TAG}`);
    await expect
      .poll(async () => (await sql("select string_agg(title_fa, '|' order by sort_order, id) from useful_links where link_group='ieee'")).split('|').at(-2))
      .toBe(`لینک آزمون ${TAG}`);
    await rows
      .filter({ hasText: `لینک آزمون ${TAG}` })
      .getByRole('button', { name: 'حذف لینک' })
      .click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await toast('لینک حذف شد');
    await expectSql(`select count(*) from audit_logs where action like 'link.%' and id > ${A0}`, '2');
  });

  await test.step('reference data: a province with a city cannot go; a city in use cannot go; faculty majors; dormitory', async () => {
    await pg.getByRole('button', { name: 'داده‌های پایه' }).click();
    await pg.getByRole('button', { name: 'استان جدید' }).click();
    let dlg = pg.getByRole('dialog');
    await L(dlg, 'نام').fill(`استان آزمون ${TAG}`);
    await L(dlg, 'ترتیب').fill('99');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('استان اضافه شد');
    const prow = pg.locator('tbody tr').filter({ hasText: `استان آزمون ${TAG}` });
    await prow.getByRole('button', { name: 'شهرها' }).click();
    await expect(pg.getByRole('heading', { name: `شهرهای استان آزمون ${TAG}` })).toBeVisible();
    await pg.getByRole('button', { name: 'شهر جدید' }).click();
    dlg = pg.getByRole('dialog');
    await L(dlg, 'نام').fill(`شهر آزمون ${TAG}`);
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('شهر اضافه شد');
    await prow.getByRole('button', { name: 'حذف استان' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await toast('شهر دارد؛ اول شهرهایش را حذف کنید');
    await pg.getByRole('button', { name: 'انصراف' }).click();
    await pg
      .locator('tbody tr')
      .filter({ hasText: `شهر آزمون ${TAG}` })
      .getByRole('button', { name: 'حذف شهر' })
      .click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await toast('شهر حذف شد');
    await prow.getByRole('button', { name: 'حذف استان' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await toast('استان حذف شد');
    await expectSql(`select count(*) from provinces where name_fa='استان آزمون ${TAG}'`, '0');
    // Tabriz is in the profiles made by the setup
    const usedCity = await sql('select c.id from cities c join user_residence r on r.city_id=c.id limit 1');
    expect(usedCity).not.toBe('');
    const del = await api(pg, 'DELETE', `/admin/reference/cities/${usedCity}`);
    expect(del[0]).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(del[1])).toMatch(/in_use|پروفایل/);
    await expectSql(`select count(*) from cities where id=${usedCity}`, '1');

    const FAC = await sql('select id from faculties order by sort_order, id limit 1');
    const majors = () => sql(`select string_agg(major_id::text, ',' order by major_id) from faculty_majors where faculty_id=${FAC}`);
    const before = await majors();
    await pg.getByRole('button', { name: 'دانشکده‌ها' }).click();
    const frow = pg.locator('tbody tr').first();
    await expect(frow.getByRole('button', { name: 'حذف دانشکده' }), 'a faculty in use').toBeDisabled();
    await frow.getByRole('button', { name: 'رشته‌ها' }).click();
    dlg = pg.getByRole('dialog');
    const boxes = dlg.locator('input[type=checkbox]');
    await expect(boxes.first()).toBeVisible();
    await boxes.first().setChecked(!(await boxes.first().isChecked()));
    await dlg.getByRole('button', { name: /^ذخیره/ }).click();
    await toast('ذخیره شد');
    expect(await majors()).not.toBe(before);

    await pg.getByRole('button', { name: 'خوابگاه‌ها' }).click();
    await pg.getByRole('button', { name: 'خوابگاه جدید' }).click();
    dlg = pg.getByRole('dialog');
    await L(dlg, 'نام').fill(`خوابگاه آزمون ${TAG}`);
    await L(dlg, 'ترتیب').fill('50');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('خوابگاه اضافه شد');
    const drow = pg.locator('tbody tr').filter({ hasText: `خوابگاه آزمون ${TAG}` });
    await drow.getByRole('button', { name: 'ویرایش خوابگاه' }).click();
    dlg = pg.getByRole('dialog');
    await dlg.getByRole('switch').uncheck();
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('تغییرات ذخیره شد');
    await expect(drow).toContainText('غیرفعال');
    await expectSql(`select is_active from dormitories where name_fa='خوابگاه آزمون ${TAG}'`, 'f');
    expect((await publicPage('/api/reference/dormitories')).html, 'an inactive dormitory is not offered').not.toContain(`خوابگاه آزمون ${TAG}`);
  });

  await test.step('security: a locked account and a noisy IP, unlocked from the panel', async () => {
    for (let i = 0; i < 8; i++)
      await sql(
        `insert into security_events (event_type, target, ip, path, created_at) values ('login_failed', '09900000009', '10.9.9.9', '/api/auth/login', now() - interval '${i} minutes')`,
      );
    await sql("insert into security_events (event_type, target, ip, path) values ('account_locked', '09900000009', '10.9.9.9', '/api/auth/login')");
    await pg.goto('/admin/security');
    const locked = pg.locator('section[aria-labelledby="locked-t"]');
    await expect(locked).toContainText('۰۹۹۰۰۰۰۰۰۰۹');
    const ips = pg.locator('section[aria-labelledby="ips-t"]');
    await expect(ips).toContainText('10.9.9.9');
    await ips.getByRole('button', { name: '10.9.9.9' }).click();
    await expect(pg).toHaveURL(/ip=10\.9\.9\.9/);
    await expect(pg.locator('tbody tr')).toHaveCount(9);
    await pg.getByLabel('نوع').selectOption('account_locked');
    await expect(pg.locator('tbody tr')).toHaveCount(1);
    await locked.getByRole('button', { name: 'باز کردن', exact: true }).click();
    let dlg = pg.getByRole('dialog');
    await dlg.getByRole('button', { name: 'باز کردن قفل' }).click();
    await toast('قفل حساب باز شد');
    await expect(locked.getByText('الان حسابی قفل نیست.')).toBeVisible();
    await expectSql("select count(*) from security_events where event_type='unlocked' and target='09900000009'", '1');
    await ips.getByRole('button', { name: 'رفع محدودیت' }).first().click();
    await pg.getByRole('dialog').getByRole('button', { name: 'رفع محدودیت' }).click();
    await toast('محدودیت IP');
    await locked.getByRole('button', { name: 'باز کردن دستی' }).click();
    dlg = pg.getByRole('dialog');
    await dlg.getByRole('button', { name: 'باز کردن قفل' }).click();
    await expect(dlg.getByText('شماره موبایل، ایمیل یا IP رو وارد کن')).toBeVisible();
    await L(dlg, 'IP').fill('999.1');
    await dlg.getByRole('button', { name: 'باز کردن قفل' }).click();
    await expect(dlg.getByText('IP درست نیست')).toBeVisible();
    await dlg.getByRole('button', { name: 'انصراف' }).click();
  });

  await test.step('audit log: area, actor, dates, record type', async () => {
    const items = pg.locator('section[aria-labelledby="audit-t"] ol > li');
    await pg.getByRole('button', { name: 'گزارش فعالیت‌ها' }).click();
    await expect(pg).toHaveURL(/tab=audit/);
    await pg.getByRole('combobox', { name: 'بخش', exact: true }).selectOption('certificate.');
    await expect(items.first()).toContainText('گواهی');
    for (const t of (await items.allInnerTexts()).slice(0, 5)) expect(t).toContain('گواهی');
    await pg.getByRole('combobox', { name: 'بخش', exact: true }).selectOption('security.');
    await expect(items.first()).toContainText('قفل یک حساب یا IP رو باز کرد');
    await pg.getByLabel('انجام‌دهنده').selectOption(adminId);
    await expect(items.first()).toContainText('مدیر سایت');
    await pg.getByLabel('از تاریخ').fill('1399/01/01');
    await pg.getByLabel('تا تاریخ').fill('1399/12/29');
    await pg.getByRole('button', { name: 'اعمال تاریخ' }).click();
    await expect(pg.getByText('فعالیتی با این فیلترها نیست.').first()).toBeVisible();
    await pg.getByLabel('تا تاریخ').fill('1398/01/01');
    await pg.getByRole('button', { name: 'اعمال تاریخ' }).click();
    await expect(pg.getByText('«تا» باید بعد از «از» باشه').first()).toBeVisible();
    await pg.getByRole('button', { name: 'پاک کردن' }).click();
    await items
      .first()
      .getByRole('button', { name: /^[a-z_]+/ })
      .click();
    await expect(pg.getByText(/فقط رکوردهای «/)).toBeVisible();
    await pg.goto('/admin');
    await pg.getByRole('link', { name: 'همهٔ فعالیت‌ها' }).click();
    await expect(pg).toHaveURL(/\/admin\/security\?tab=audit/);
  });
  await ctx.close();

  await test.step('mobile: every page of this part fits', async () => {
    const m = await session(browser, ADMIN, { viewport: { width: 390, height: 844 } });
    for (const u of [
      '/admin/messages',
      `/admin/messages?id=${M1}`,
      '/admin/certificates',
      '/admin/certificates/template',
      '/admin/settings',
      '/admin/settings?tab=reference',
      '/admin/security',
      '/admin/security?tab=audit',
    ]) {
      await m.pg.goto(u);
      await m.pg.waitForLoadState('networkidle');
      expect(await m.pg.evaluate(() => document.documentElement.scrollWidth), u).toBeLessThanOrEqual(390);
    }
    await m.ctx.close();
  });
});

test.afterAll(() => expect(takeErrors().filter((e) => !/status of (400|401|403|404|409)/.test(e))).toEqual([]));
