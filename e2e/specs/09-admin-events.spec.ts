import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { eventId, expectSql, sql, userId } from '../support/db';
import { L, apiAs, apiLogSince, logPos, parseCsv, session, takeErrors } from '../support/helpers';

const ADMIN = '09120000000';
const TITLE = 'رویداد آزمایشی پنل';
const faDigits = (s: string) => s.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
/** Today + days as a Jalali date (yyyy/mm/dd, Latin digits), Tehran time. */
const jdate = (pg: Page, days: number) =>
  pg.evaluate((days) => {
    const p = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(
      new Date(Date.now() + days * 864e5),
    );
    const g = (t: string) => p.find((x) => x.type === t)!.value;
    return `${g('year')}/${g('month')}/${g('day')}`;
  }, days);

/** Calls the API from the page as the signed-in user (with its CSRF token). */
const apiFromPage = (pg: Page, method: string, path: string, body: unknown) =>
  pg.evaluate(
    async ([method, path, body]) => {
      const t = (await (await fetch('/api/auth/me')).json()).csrfToken;
      const r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': t }, body: JSON.stringify(body) });
      return [r.status, await r.text()] as const;
    },
    [method, path, body] as const,
  );

test('events panel: list, editor, publish, registrations, attendance, submissions, discount, results, cancel', async ({ browser }) => {
  test.setTimeout(300_000);
  const { ctx, pg } = await session(browser, ADMIN);
  let eid = '';
  let slug = '';
  let code = '';

  await test.step('list: filters and search', async () => {
    await pg.goto('/admin/events');
    await expect(pg.getByRole('heading', { name: 'رویدادها', level: 1 })).toBeVisible();
    await expect(pg.locator('tbody tr')).toHaveCount(Number(await sql('select count(*) from events')));
    await pg.getByLabel('نوع رویداد').selectOption('competition');
    await pg.waitForURL(/type=competition/);
    await expect(pg.locator('tbody tr')).toHaveCount(Number(await sql("select count(*) from events where event_type='competition'")));
    await pg.getByRole('button', { name: 'لغوشده' }).click();
    await expect(pg.getByText('رویدادی با این فیلترها پیدا نشد.').first()).toBeVisible();
    await pg.goto('/admin/events');
    await pg.getByPlaceholder('جستجوی عنوان').fill('KiCad');
    await expect(pg.locator('tbody tr')).toHaveCount(1);
    await pg.getByRole('link', { name: 'رویداد جدید' }).click();
    await pg.waitForURL(/\/admin\/events\/new$/);
  });

  await test.step('editor: validation, then a draft with 2 sessions and 2 questions', async () => {
    const [d3, d10, d2] = [await jdate(pg, 3), await jdate(pg, 10), await jdate(pg, 2)];
    const create = pg.getByRole('button', { name: 'ساخت رویداد (پیش‌نویس)' });
    await create.click();
    await expect(pg.getByText('عنوان حداقل ۳ حرف باشه.').first()).toBeVisible();
    await expect(L(pg, 'عنوان')).toBeFocused();
    await L(pg, 'عنوان').fill(TITLE);
    await pg.getByLabel('خلاصه', { exact: true }).fill('یه رویداد برای آزمودن پنل مدیریت.');
    await pg.getByRole('textbox', { name: 'توضیحات کامل' }).click();
    await pg.keyboard.type('پاراگراف اول');
    await pg.getByRole('button', { name: 'پررنگ' }).click();
    await pg.keyboard.type(' مهم');
    await pg.getByLabel('ظرفیت').fill('3');
    await L(pg, 'قیمت (تومان)').fill('50000');
    await expect(pg.getByText('۵۰,۰۰۰ تومان').first()).toBeVisible();
    await pg.getByLabel('قیمت اعضا (تومان)').fill('60000');
    await pg.getByLabel('عنوان جلسهٔ ۱').fill('جلسهٔ اول');
    await pg.getByLabel('تاریخ جلسهٔ ۱').fill(d3);
    await pg.getByLabel('ساعت شروع جلسهٔ ۱').fill('18:00');
    await pg.getByLabel('ساعت پایان جلسهٔ ۱').fill('16:00');
    await create.click();
    await expect(pg.getByText('قیمت اعضا از قیمت عادی بیشتره.').first()).toBeVisible();
    await expect(pg.getByText('پایان باید بعد از شروع باشه').first()).toBeVisible();
    await pg.getByLabel('قیمت اعضا (تومان)').fill('40000');
    await pg.getByLabel('ساعت شروع جلسهٔ ۱').fill('۱۶:۰۰');
    await pg.getByLabel('ساعت پایان جلسهٔ ۱').fill('18:00');
    await pg.getByRole('button', { name: 'افزودن جلسه' }).click();
    await expect(pg.getByLabel('تاریخ جلسهٔ ۲'), 'a new session starts a week later, same time').toHaveValue(faDigits(d10));
    await expect(pg.getByLabel('ساعت شروع جلسهٔ ۲')).toHaveValue('۱۶:۰۰');
    await pg.getByRole('button', { name: 'متن کوتاه' }).click();
    await L(pg, 'متن سؤال').fill('رشتهٔ شما');
    await pg.getByRole('button', { name: 'انتخابی', exact: true }).click();
    await L(pg, 'متن سؤال').fill('سطح آشنایی');
    await create.click();
    await expect(pg.getByText('گزینه‌ها رو بنویس (هر کدوم یه خط).').first()).toBeVisible();
    await pg.getByLabel('گزینه‌ها').fill('مبتدی\nمتوسط\nحرفه‌ای');
    await pg.getByRole('switch', { name: 'فراخوان پوستر یا خلاصه' }).check();
    await pg.getByLabel('مهلت ارسال — تاریخ').fill(d2);
    await pg.getByLabel('مهلت ارسال — ساعت').fill('23:59');
    await pg.getByRole('button', { name: 'English' }).click();
    await pg.getByLabel('Title').fill('Panel Test Event');
    await pg.getByRole('button', { name: 'فارسی' }).click();
    await create.click();
    await expect(pg.getByText('رویداد ساخته شد (پیش‌نویس)').first()).toBeVisible();
    await pg.waitForURL(/\/admin\/events\/\d+$/);
    eid = pg.url().split('/').pop()!;
    const row = (
      await sql(
        `select status, price, member_price, capacity, title_en, (select count(*) from event_sessions where event_id=${eid}), (select count(*) from event_form_fields where event_id=${eid}), submissions_close_at is not null, description_fa from events where id=${eid}`,
      )
    ).split('|');
    expect(row.slice(0, 8)).toEqual(['draft', '500000', '400000', '3', 'Panel Test Event', '2', '2', 't']);
    expect(row[8]).toMatch(/<b>|<strong>/);
    await expectSql(`select to_char(starts_at at time zone 'Asia/Tehran','HH24:MI') from event_sessions where event_id=${eid} order by starts_at limit 1`, '16:00');
    await expectSql(`select options from event_form_fields where event_id=${eid} and field_type='select'`, '["مبتدی","متوسط","حرفه‌ای"]');
    await expectSql(`select count(*) from event_staff where event_id=${eid} and staff_role='manager'`, '1');
    await expect(pg.getByRole('button', { name: 'ذخیرهٔ تغییرات' })).toBeDisabled();
    await expect(pg.getByRole('navigation', { name: 'بخش‌های رویداد' }).getByRole('link')).toHaveCount(4);
  });

  await test.step('editor: staff by phone, a speaker, publish', async () => {
    await pg.getByLabel('موبایل نیروی تازه').fill('09900000009');
    await pg.getByRole('button', { name: 'افزودن', exact: true }).last().click();
    await expect(pg.getByText('کاربری با این شماره پیدا نشد').first()).toBeVisible();
    await pg.getByLabel('موبایل نیروی تازه').fill('۰۹۳۵۱۱۱۲۲۵۵');
    await pg.getByRole('button', { name: 'افزودن', exact: true }).last().click();
    await expect(pg.getByLabel('نقش آروین ثقفی')).toHaveValue('checkin');
    await pg.locator('section[aria-labelledby="sp-t"]').getByRole('button', { name: 'افزودن' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'انتخاب' }).first().click();
    await expect(pg.getByText('تغییرات ذخیره‌نشده').first()).toBeVisible();
    await pg.getByRole('button', { name: 'ذخیره و انتشار' }).click();
    await expect(pg.getByText('رویداد منتشر شد').first()).toBeVisible();
    await expectSql(`select status from events where id=${eid}`, 'published');
    await expectSql(`select count(*) from event_staff where event_id=${eid}`, '2');
    await expectSql(`select count(*) from event_speakers where event_id=${eid}`, '1');
    slug = await sql(`select slug from events where id=${eid}`);
    await expect(pg.getByRole('link', { name: 'صفحهٔ عمومی' })).toHaveAttribute('href', `/events/${slug}`);
  });

  await test.step('two people register (answers), one sends an abstract', async () => {
    const fid = await sql(`select id from event_form_fields where event_id=${eid} and field_type='select'`);
    const fid2 = await sql(`select id from event_form_fields where event_id=${eid} and field_type='text'`);
    for (const phone of ['09900000002', '09900000003']) {
      const s = await session(browser, phone);
      const r = await apiFromPage(s.pg, 'POST', `/events/${slug}/register`, {
        answers: [
          { fieldId: fid, value: 'متوسط' },
          { fieldId: fid2, value: 'برق' },
        ],
      });
      expect([200, 201], r[1]).toContain(r[0]);
      if (phone === '09900000002') {
        const a = await apiFromPage(s.pg, 'POST', `/events/${slug}/submissions`, {
          title: 'پیش‌بینی بار شبکه با یادگیری عمیق',
          authors: 'ترانه جعفری',
          abstract: 'در این پژوهش یک مدل یادگیری عمیق برای پیش‌بینی بار کوتاه‌مدت شبکهٔ برق تبریز ارائه می‌شود و با روش‌های کلاسیک مقایسه می‌شود.',
        });
        expect([200, 201], a[1]).toContain(a[0]);
      }
      await s.ctx.close();
    }
  });

  await test.step('registrations: tabs, details with answers, manual confirm, CSV with the questions', async () => {
    await pg.goto(`/admin/events/${eid}/registrations`);
    await expect(pg.locator('tbody tr')).toHaveCount(2);
    await expect(pg.getByRole('button', { name: /^منتظر پرداخت/ })).toContainText('۲');
    await pg.getByRole('button', { name: 'جزئیات ثبت‌نام ترانه جعفری' }).click();
    const det = pg.getByRole('complementary', { name: 'ثبت‌نام ترانه جعفری' });
    await expect(det.getByText('متوسط')).toBeVisible();
    await expect(det.getByText('برق', { exact: true })).toBeVisible();
    await det.getByRole('button', { name: 'قطعی کردن' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'قطعی شود' }).click();
    await expect(pg.getByText('ثبت‌نام ترانه جعفری قطعی شد').first()).toBeVisible();
    await expect(det.getByText('ثبت‌نام قطعی')).toBeVisible();
    code = await sql(`select checkin_code from event_registrations r join users u on u.id=r.user_id where event_id=${eid} and u.phone='09900000002'`);
    await expect(det.getByText(code)).toBeVisible();
    const download = pg.waitForEvent('download');
    await pg.getByRole('button', { name: 'خروجی Excel' }).click();
    const rows = parseCsv(readFileSync(await (await download).path(), 'utf8'));
    expect(rows[0].slice(-2)).toEqual(['رشتهٔ شما', 'سطح آشنایی']);
    expect(rows).toHaveLength(3);
    expect(rows.slice(1).some((r) => r[r.length - 1] === 'متوسط')).toBe(true);
    await pg.getByRole('button', { name: /^قطعی/ }).first().click();
    await expect(pg.locator('tbody tr')).toHaveCount(1);
  });

  await test.step('attendance: grid toggle, ticket code for session 2, duplicates and unknown codes', async () => {
    const attended = () => sql(`select count(*) from session_attendance a join event_registrations r on r.id=a.registration_id where r.event_id=${eid}`);
    await pg.goto(`/admin/events/${eid}/attendance`);
    const cell = pg.getByRole('button', { name: 'ترانه جعفری — جلسهٔ ۱' });
    await expect(cell).toHaveAttribute('aria-pressed', 'false');
    await cell.click();
    await expect(cell).toHaveAttribute('aria-pressed', 'true');
    expect(await attended()).toBe('1');
    await pg.reload();
    await expect(pg.getByRole('button', { name: 'ترانه جعفری — جلسهٔ ۱' })).toHaveAttribute('aria-pressed', 'true');
    const s2 = await sql(`select id from event_sessions where event_id=${eid} order by starts_at offset 1 limit 1`);
    await pg.getByLabel('جلسه', { exact: true }).selectOption(s2);
    await pg.getByLabel('کد بلیت').fill(code.toLowerCase());
    await pg.getByRole('button', { name: 'ثبت', exact: true }).click();
    await expect(pg.getByText('ترانه جعفری — جلسهٔ ۲ ثبت شد').first()).toBeVisible();
    await expect(pg.getByRole('button', { name: 'ترانه جعفری — جلسهٔ ۲' })).toHaveAttribute('aria-pressed', 'true');
    await pg.getByLabel('کد بلیت').fill(code);
    await pg.getByRole('button', { name: 'ثبت', exact: true }).click();
    await expect(pg.getByText('قبلاً برای جلسهٔ ۲ ثبت شده بود').first()).toBeVisible();
    await pg.getByLabel('کد بلیت').fill('NOPE1234');
    await pg.getByRole('button', { name: 'ثبت', exact: true }).click();
    await expect(pg.getByText('بلیت NOPE1234 پیدا نشد').first()).toBeVisible();
    await expect(pg.getByText('۱ از ۱').first()).toBeVisible();
    await pg.getByRole('button', { name: 'ترانه جعفری — جلسهٔ ۱' }).click();
    await expect(pg.getByRole('button', { name: 'ترانه جعفری — جلسهٔ ۱' })).toHaveAttribute('aria-pressed', 'false');
    expect(await attended()).toBe('1');
    await expect(pg.getByRole('button', { name: 'روشن کردن دوربین' })).toBeVisible();
  });

  await test.step('submissions: accept with a note', async () => {
    await pg.goto(`/admin/events/${eid}/submissions`);
    await expect(pg.getByRole('heading', { name: 'پیش‌بینی بار شبکه با یادگیری عمیق', level: 2 })).toBeVisible();
    await pg.getByLabel('یادداشت داوری').fill('ارائهٔ پوستر در روز دوم');
    await pg.getByRole('button', { name: 'پذیرش' }).click();
    await expect(pg.getByText('اثر پذیرفته شد و به نویسنده پیامک رفت').first()).toBeVisible();
    await expectSql(`select status, review_note from event_submissions where event_id=${eid}`, 'accepted|ارائهٔ پوستر در روز دوم');
    await pg.getByRole('button', { name: /^پذیرفته/ }).click();
    await expect(pg.getByRole('button', { name: /^پیش‌بینی بار/ })).toBeVisible();
  });

  await test.step('editor: save; a taken slug is refused; locks once people registered', async () => {
    await pg.goto(`/admin/events/${eid}`);
    await pg.getByLabel('خلاصه', { exact: true }).fill('خلاصهٔ تازه');
    await pg.getByLabel('نامک (slug)').fill('robotabriz-1405');
    await pg.getByRole('button', { name: 'ذخیرهٔ تغییرات' }).click();
    await expect(pg.getByText('این نامک قبلاً استفاده شده است').first()).toBeVisible();
    await pg.getByLabel('نامک (slug)').fill(slug);
    await pg.getByRole('button', { name: 'ذخیرهٔ تغییرات' }).click();
    await expect(pg.getByText('تغییرات ذخیره شد').first()).toBeVisible();
    await expectSql(`select summary_fa, title_en from events where id=${eid}`, 'خلاصهٔ تازه|Panel Test Event');
    await expect(pg.getByRole('button', { name: 'حذف جلسهٔ ۲' }), 'someone checked in').toBeDisabled();
    await expect(pg.getByRole('switch', { name: 'رویداد تیمیه' })).toBeDisabled();
    await pg.getByRole('button', { name: 'برگرداندن به پیش‌نویس' }).click();
    await expect(pg.getByText('رویداد ثبت‌نامی دارد؛ به پیش‌نویس برنمی‌گردد').first()).toBeVisible();
  });

  await test.step('discount: a code for this event with a price preview; disable it', async () => {
    const d10 = await jdate(pg, 10);
    await pg.goto('/admin/discounts');
    await pg.getByRole('button', { name: 'کد تخفیف جدید' }).click();
    let side = pg.getByRole('complementary', { name: 'کد تخفیف جدید' });
    await L(side, 'کد').fill('PANELT25');
    await L(side, 'درصد تخفیف').fill('25');
    await L(side, 'محدوده').selectOption('one_event');
    await side.getByRole('button', { name: 'ساخت کد' }).click();
    await expect(side.getByText('انتخاب کن', { exact: true })).toBeVisible();
    await L(side, 'رویداد').selectOption(eid);
    await expect(side.getByText('−۱۲,۵۰۰ تومان')).toBeVisible();
    await expect(side.getByText('۳۷,۵۰۰ تومان')).toBeVisible();
    await side.getByLabel('تا تاریخ').fill(d10);
    await side.getByLabel('سقف استفاده').fill('10');
    await side.getByRole('button', { name: 'ساخت کد' }).click();
    await expect(pg.getByText('کد PANELT25 ساخته شد').first()).toBeVisible();
    await expectSql(
      "select percent_off, applies_to, event_id, max_uses, to_char(valid_until at time zone 'Asia/Tehran','HH24:MI') from discount_codes where code='PANELT25'",
      `25|one_event|${eid}|10|23:59`,
    );
    await pg.getByRole('button', { name: 'ویرایش PANELT25' }).click();
    side = pg.getByRole('complementary', { name: 'ویرایش PANELT25' });
    await side.getByRole('switch', { name: 'فعال' }).uncheck();
    await side.getByRole('button', { name: 'ذخیره' }).click();
    await expect(pg.getByText('کد PANELT25 ذخیره شد').first()).toBeVisible();
    await expect(pg.locator('tr', { hasText: 'PANELT25' }).getByText('غیرفعال')).toBeVisible();
  });

  await test.step('results: competition scores (RoboTabriz round 1: +1, a bad time, emptied, back)', async () => {
    const robo = await eventId('robotabriz-1405');
    const team = await sql(`select id from event_teams where event_id=${robo} and name='Volt Riders'`);
    const score = () => sql(`select score from competition_scores where event_id=${robo} and team_id=${team} and round_no=1`);
    await pg.goto(`/admin/events/${robo}/results`);
    const box = pg.getByLabel('امتیاز Volt Riders');
    if ((await box.inputValue()) === '') {
      // no score yet on a fresh database: start from one
      await box.fill('10');
      await pg.getByRole('button', { name: 'ذخیره و انتشار نتایج' }).click();
      await expect(pg.getByText('نتایج راند ۱ ذخیره شد').first()).toBeVisible();
    }
    const old = await box.inputValue();
    await box.fill(String(Number(old) + 1));
    await pg.getByRole('button', { name: 'ذخیره و انتشار نتایج' }).click();
    await expect(pg.getByText('نتایج راند ۱ ذخیره شد').first()).toBeVisible();
    await expect.poll(score).toBe(String(Number(old) + 1));
    await pg.getByLabel('بهترین زمان Volt Riders').fill('2:7');
    await pg.getByRole('button', { name: 'ذخیره و انتشار نتایج' }).click();
    await expect(pg.getByText('زمان «Volt Riders» رو مثل ۰۲:۱۴ بنویس.').first()).toBeVisible();
    await pg.getByRole('button', { name: 'بی‌خیال تغییرات' }).click();
    // emptied and saved: the team comes off the round (no row, not a 0 that would still rank it)
    await pg.getByLabel('امتیاز Volt Riders').fill('');
    await pg.getByRole('button', { name: 'ذخیره و انتشار نتایج' }).click();
    await expect(pg.getByText('نتایج راند ۱ ذخیره شد').first()).toBeVisible();
    await expect.poll(score).toBe('');
    await expect(pg.locator('tr', { hasText: 'Volt Riders' }).getByText('منتظر داور')).toBeVisible();
    await pg.getByLabel('امتیاز Volt Riders').fill(old);
    await pg.getByRole('button', { name: 'ذخیره و انتشار نتایج' }).click();
    await expect(pg.getByText('نتایج راند ۱ ذخیره شد').first()).toBeVisible();
    await expect.poll(score).toBe(old);
  });

  await test.step('cancel the event: SMS to everyone registered', async () => {
    const pos = logPos();
    await pg.goto(`/admin/events/${eid}`);
    await pg.getByRole('button', { name: 'لغو رویداد' }).click();
    const dlg = pg.getByRole('dialog');
    await dlg.getByLabel('متن پیامک').fill('رویداد آزمایشی لغو شد.');
    await dlg.getByRole('button', { name: 'لغو رویداد و ارسال پیامک' }).click();
    await expect(pg.getByText('رویداد لغو شد و به ثبت‌نامی‌ها پیامک رفت').first()).toBeVisible();
    await expect(pg.getByText('این رویداد لغو شده.').first()).toBeVisible();
    await expectSql(`select status from events where id=${eid}`, 'cancelled');
    await expect.poll(() => apiLogSince(pos).split('رویداد آزمایشی لغو شد.').length - 1).toBeGreaterThanOrEqual(2);
    await expectSql(`select string_agg(status, ',' order by id) from event_registrations where event_id=${eid}`, 'confirmed,cancelled');
  });

  await test.step('dashboard links; mobile pages fit', async () => {
    await pg.goto('/admin');
    await expect(pg.getByRole('link', { name: 'رویداد جدید' })).toBeVisible();
    const up = pg.locator('section[aria-labelledby="up-t"] tbody a');
    if (await up.count()) expect(await up.first().getAttribute('href')).toMatch(/^\/admin\/events\//);
    const robo = await eventId('robotabriz-1405');
    const m = await session(browser, ADMIN, { viewport: { width: 390, height: 844 } });
    for (const u of [
      '/admin/events',
      `/admin/events/${eid}`,
      '/admin/events/new',
      `/admin/events/${eid}/registrations`,
      `/admin/events/${eid}/attendance`,
      `/admin/events/${eid}/submissions`,
      `/admin/events/${robo}/results`,
      '/admin/discounts',
    ]) {
      await m.pg.goto(u);
      await m.pg.waitForLoadState('networkidle');
      expect(await m.pg.evaluate(() => document.documentElement.scrollWidth), u).toBeLessThanOrEqual(391);
    }
    await m.ctx.close();
  });
  await ctx.close();
});

test('an event organizer sees and edits only their own events', async ({ browser }) => {
  const ORG = '09900000004';
  const admin = await apiAs(ADMIN);
  const uid = await userId(ORG);
  await admin.call('POST', `admin/users/${uid}/roles`, { roleKey: 'event_organizer' });
  try {
    const { ctx, pg } = await session(browser, ORG, { fresh: true });
    await pg.goto('/admin/events');
    await expect(pg.getByText('هنوز رویدادی نساختی.').first()).toBeVisible();
    await expect(pg.getByRole('navigation', { name: 'بخش‌های پنل' }).getByRole('link')).toHaveCount(2); // dashboard + events
    await pg.goto(`/admin/events/${await eventId('robotabriz-1405')}`);
    await expect(pg.getByText('به این رویداد دسترسی نداری.').first()).toBeVisible();
    await pg.goto('/admin/events/new');
    await L(pg, 'عنوان').fill(TITLE + ' سازمان‌دهنده');
    await pg.getByLabel('تاریخ جلسهٔ ۱').fill(await jdate(pg, 3));
    await pg.getByLabel('ساعت شروع جلسهٔ ۱').fill('10:00');
    await pg.getByLabel('ساعت پایان جلسهٔ ۱').fill('12:00');
    await pg.locator('section[aria-labelledby="sp-t"]').getByRole('button', { name: 'افزودن' }).click();
    await expect(pg.getByRole('dialog').getByRole('button', { name: 'انتخاب' }).first()).toBeVisible();
    await pg.keyboard.press('Escape');
    await pg.getByRole('button', { name: 'ساخت رویداد (پیش‌نویس)' }).click();
    await expect(pg.getByText('رویداد ساخته شد (پیش‌نویس)').first()).toBeVisible();
    await expect(pg.getByLabel('نقش نازنین حیدری'), "can't drop their own access").toBeDisabled();
    await pg.goto('/admin/events');
    await expect(pg.locator('tbody tr')).toHaveCount(1);
    // someone else's event stays closed through the API as well
    expect(await pg.evaluate(async (id) => (await fetch(`/api/admin/events/${id}`)).status, await eventId('robotabriz-1405'))).toBe(403);
    await ctx.close();
  } finally {
    await admin.call('DELETE', `admin/users/${uid}/roles/event_organizer`);
    await admin.dispose();
  }
});

test.afterAll(() => expect(takeErrors().filter((e) => !/status of (400|401|403|404|409)/.test(e))).toEqual([]));
