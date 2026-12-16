import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { courseId, eventId, expectSql, sql } from '../support/db';
import { esc, parseCsv, session, takeErrors } from '../support/helpers';

const ADMIN = '09120000000';
const fa = (s: string | number) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const L = (scope: { getByLabel: (r: RegExp) => any }, name: string) => scope.getByLabel(new RegExp('^' + esc(name) + '( \\*)?$'));
const speaker = "(select s.id from speakers s join users u on u.id=s.user_id where u.phone='09351112255')";

test('course review, course price and shares, payments with a refund, instructor payouts', async ({ browser }) => {
  test.setTimeout(240_000);
  // the course the instructor sent for review in 06-teach
  const REVIEW = await sql("select id from courses where title_fa='آزمایش پنل مدرس'");
  expect(REVIEW, 'run after 06-teach').not.toBe('');
  await sql(`update courses set status='in_review', submitted_at=now() - interval '1 hour', review_note=null where id=${REVIEW}`);
  const PY = await courseId('python-for-electrical-engineers');
  const [price0, list0, desc0] = (await sql(`select price, list_price, md5(coalesce(description_fa,'')) from courses where id=${PY}`)).split('|');
  const { ctx, pg } = await session(browser, ADMIN);

  await test.step('courses: queue, tabs, request changes, publish, archive', async () => {
    await pg.goto('/admin/courses');
    const queue = pg.locator('section[aria-labelledby="queue-t"]');
    await expect(queue).toContainText('آزمایش پنل مدرس');
    await expect(pg.getByRole('navigation', { name: 'بخش‌های پنل' }).getByRole('link', { name: /دوره‌ها/ })).toContainText('۱');
    await expect(pg.locator('tbody tr')).toHaveCount(Number(await sql('select count(*) from courses')));
    await pg.getByRole('button', { name: /^منتشرشده/ }).click();
    await expect(pg.locator('tbody tr')).toHaveCount(Number(await sql("select count(*) from courses where status='published'")));
    await queue.getByRole('button', { name: 'درخواست اصلاح' }).click();
    const dlg = pg.getByRole('dialog');
    await dlg.getByRole('button', { name: 'ارسال برای مدرس' }).click();
    await expect(dlg.getByText('بنویس چه چیزی باید اصلاح بشه')).toBeVisible();
    await L(dlg, 'چه چیزی باید اصلاح بشه').fill('صدای ویدیوی اول ضعیفه.');
    await dlg.getByRole('button', { name: 'ارسال برای مدرس' }).click();
    await expect(pg.getByText('درخواست اصلاح برای «آزمایش پنل مدرس» فرستاده شد').first()).toBeVisible();
    await expectSql(`select status, review_note from courses where id=${REVIEW}`, 'changes_requested|صدای ویدیوی اول ضعیفه.');
    await expect(queue).toHaveCount(0);
    await pg.goto(`/admin/courses/${REVIEW}`);
    await expect(pg.getByText('صدای ویدیوی اول ضعیفه.').first()).toBeVisible();
    await pg.getByRole('button', { name: 'انتشار مستقیم' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'منتشر شود' }).click();
    await expect(pg.getByText('«آزمایش پنل مدرس» منتشر شد').first()).toBeVisible();
    await expectSql(`select status from courses where id=${REVIEW}`, 'published');
    await expect(pg.locator('section[aria-labelledby="cs-t"]').getByText('منتشرشده')).toBeVisible();
    await pg.getByRole('button', { name: /^بایگانی/ }).click();
    await expect(pg.getByText('دوره بایگانی شد').first()).toBeVisible();
    await expectSql(`select status from courses where id=${REVIEW}`, 'archived');
  });

  await test.step('course page: price rules (the rest of the course kept), instructor share, stats', async () => {
    await pg.goto(`/admin/courses/${PY}`);
    const box = pg.locator('section[aria-labelledby="pr-t"]');
    await L(box, 'قیمت (تومان)').fill('950000');
    await L(box, 'قیمت قبل از تخفیف').fill('900000');
    await box.getByRole('button', { name: 'ذخیرهٔ قیمت' }).click();
    await expect(box.getByText('قیمت قبل از تخفیف باید از قیمت فعلی بیشتر باشه.')).toBeVisible();
    await L(box, 'قیمت قبل از تخفیف').fill('۱۵۰۰۰۰۰');
    await L(box, 'قیمت اعضا').fill('700000');
    await box.getByRole('button', { name: 'ذخیرهٔ قیمت' }).click();
    await expect(pg.getByText('قیمت دوره ذخیره شد').first()).toBeVisible();
    await expectSql(
      `select price, list_price, member_price, md5(coalesce(description_fa,'')), summary_en is not null from courses where id=${PY}`,
      `9500000|15000000|7000000|${desc0}|t`,
    );
    const ins = pg.locator('section[aria-labelledby="in-t"]');
    const share = ins.getByLabel(/^سهم مهندس سارا محمدی/);
    await expect(share).toHaveValue('40');
    await share.fill('120');
    await ins.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await expect(ins.getByText('جمع سهم مدرس‌ها بیشتر از ۱۰۰٪ شده.')).toBeVisible();
    await share.fill('45');
    await expect(ins.getByText('سهم انجمن: ۵۵٪')).toBeVisible();
    await ins.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await expect(pg.getByText('مدرس‌های دوره ذخیره شد').first()).toBeVisible();
    await expectSql(`select revenue_share_percent from course_instructors where course_id=${PY}`, '45');
    const stats = pg.locator('section[aria-labelledby="st-t"]');
    const n = await sql(`select count(*) from enrollments where course_id=${PY} and status='active'`);
    await expect(stats.getByText('دانشجوی فعال')).toBeVisible();
    await expect(stats.locator('dd').first()).toHaveText(fa(n));
    await expect(pg.getByRole('heading', { name: /سرفصل/ })).toBeVisible(); // the shared curriculum editor
    await sql(`update courses set price=${price0}, list_price=${list0 || 'null'}, member_price=null where id=${PY}`);
    await sql(`update course_instructors set revenue_share_percent=40 where course_id=${PY}`);
  });

  await test.step('payments: tiles, filters, refund an event payment (the seat is freed), CSV', async () => {
    await pg.goto('/admin/payments');
    await expect(pg.getByText('دریافتی موفق (تومان)').first()).toBeVisible();
    await pg.getByLabel('بابت').selectOption('course');
    await pg.waitForURL(/purpose=course/);
    await expect(pg.locator('tbody tr').first()).toContainText('دوره');
    await pg.getByLabel('بابت').selectOption('');
    await expect(pg).not.toHaveURL(/purpose=/);
    const ev = await eventId('ai-in-power-systems-1405');
    const pid = await sql(
      "insert into payments (user_id, amount, purpose, gateway, status, ref_id, paid_at, authority) select id, 1200000, 'event', 'mock', 'paid', 'PANELREFUND1', now(), 'AUTHPANELREFUND1' from users where phone='09900000008' returning id",
    );
    await sql(
      `insert into event_registrations (event_id, user_id, status, amount, payment_id, checkin_code) select ${ev}, id, 'confirmed', 1200000, ${pid}, 'PANELREF01' from users where phone='09900000008'`,
    );
    // and one cancelled at the bank, newest of its kind
    await sql(
      "insert into payments (user_id, amount, purpose, gateway, status, failure_reason, authority) select id, 450000, 'event', 'mock', 'failed', 'cancelled by user', 'AUTHPANELFAIL1' from users where phone='09900000008'",
    );
    const total = Number(await sql('select count(*) from payments'));
    await pg.goto('/admin/payments');
    await expect(pg.getByText(`${fa(total)} پرداخت`).first()).toBeVisible();
    await pg.getByPlaceholder('کد پیگیری یا موبایل').fill('PANELREFUND1');
    await expect(pg.locator('tbody tr')).toHaveCount(1);
    await pg.locator('tbody').getByRole('button', { name: 'بازگشت وجه', exact: true }).click();
    const dlg = pg.getByRole('dialog');
    await expect(dlg.getByText('ثبت‌نام لغو می‌شه و جاش آزاد می‌شه.')).toBeVisible();
    await dlg.getByRole('button', { name: 'ثبت بازگشت وجه' }).click();
    await expect(dlg.getByText('دلیل بازگشت وجه رو بنویس.')).toBeVisible();
    await L(dlg, 'دلیل').fill('انصراف شرکت‌کننده');
    await dlg.getByRole('button', { name: 'ثبت بازگشت وجه' }).click();
    await expect(pg.getByText('بازگشت وجه ثبت شد').first()).toBeVisible();
    await expectSql(`select p.status, r.status from payments p join event_registrations r on r.payment_id=p.id where p.id=${pid}`, 'refunded|cancelled');
    await expect(pg.locator('tbody tr').first().getByText('بازگشت وجه', { exact: true })).toBeVisible();
    await pg.getByPlaceholder('کد پیگیری یا موبایل').fill('');
    await expect(pg.locator('tbody tr')).not.toHaveCount(1);
    const download = pg.waitForEvent('download');
    await pg.getByRole('button', { name: 'خروجی Excel' }).click();
    const rows = parseCsv(readFileSync(await (await download).path(), 'utf8')).filter((r) => r.join('') !== '');
    expect(rows[0][0]).toBe('کد پیگیری');
    expect(rows).toHaveLength(total + 1);
    await pg.getByRole('button', { name: /^ناموفق/ }).click();
    await expect(pg.locator('tbody tr').first().getByText('انصراف در درگاه')).toBeVisible();
  });

  await test.step('payouts: draft with its sales, cancel, draft again, full IBAN (audited), paid', async () => {
    expect(await sql(`select payout_iban_encrypted is not null from speakers where id=${speaker}`), 'the instructor saved a payout account in 06-teach').toBe('t');
    await pg.goto('/admin/payouts');
    const row = pg.locator('tr', { hasText: 'مهندس سارا محمدی' });
    const avail = await sql(`select sum(amount) from instructor_earnings where speaker_id=${speaker} and status='available' and payout_id is null`);
    await row.getByRole('button', { name: 'ساخت تسویه' }).click();
    await expect(pg.getByText('پیش‌نویس تسویهٔ مهندس سارا محمدی ساخته شد').first()).toBeVisible();
    let draft = pg.locator('section[aria-labelledby="dr-t"] li').first();
    await draft.getByRole('button', { name: 'فروش‌های این تسویه' }).click();
    await expect(draft.locator('tbody tr')).toHaveCount(Number(await sql('select count(*) from instructor_earnings where payout_id=(select max(id) from instructor_payouts)')));
    await expect(row.getByRole('button', { name: 'ساخت تسویه' }), 'one open draft per instructor').toBeDisabled();
    await draft.getByRole('button', { name: 'لغو پیش‌نویس' }).click();
    await expect(pg.getByText('پیش‌نویس لغو شد').first()).toBeVisible();
    await expectSql('select status from instructor_payouts order by id desc limit 1', 'cancelled');
    await pg.locator('tr', { hasText: 'مهندس سارا محمدی' }).getByRole('button', { name: 'ساخت تسویه' }).click();
    await expect(pg.getByText('پیش‌نویس تسویهٔ مهندس سارا محمدی ساخته شد').first()).toBeVisible();
    draft = pg.locator('section[aria-labelledby="dr-t"] li').first();
    const views = () => sql("select count(*) from audit_logs where action='payout_info.view'");
    const before = Number(await views());
    await draft.getByRole('button', { name: 'نمایش شبای کامل' }).click();
    await expect(draft.getByText(/^IR\d{24}$/)).toBeVisible();
    expect(Number(await views())).toBe(before + 1);
    await draft.getByRole('button', { name: 'ثبت واریز' }).click();
    const dlg = pg.getByRole('dialog');
    await dlg.getByRole('button', { name: 'ثبت پرداخت‌شده' }).click();
    await expect(dlg.getByText('کد پیگیری انتقال بانکی رو وارد کن.')).toBeVisible();
    await L(dlg, 'کد پیگیری انتقال بانکی').fill('۱۴۰۵۰۹۱۲۰۰۱');
    await dlg.getByRole('button', { name: 'ثبت پرداخت‌شده' }).click();
    await expect(pg.getByText('واریز مهندس سارا محمدی ثبت شد').first()).toBeVisible();
    await expectSql('select status, bank_reference, amount from instructor_payouts order by id desc limit 1', `paid|14050912001|${avail}`);
    await expectSql(`select count(*) from instructor_earnings where speaker_id=${speaker} and status='available'`, '0');
    await expect(pg.locator('section[aria-labelledby="hs-t"]')).toContainText('14050912001');
  });

  await test.step('mobile: no sideways scroll', async () => {
    const m = await session(browser, ADMIN, { viewport: { width: 390, height: 844 } });
    for (const u of ['/admin/courses', `/admin/courses/${PY}`, '/admin/payments', '/admin/payouts']) {
      await m.pg.goto(u);
      await m.pg.waitForLoadState('networkidle');
      expect(await m.pg.evaluate(() => document.documentElement.scrollWidth), u).toBeLessThanOrEqual(391);
    }
    await m.ctx.close();
  });
  await ctx.close();
});

test.afterAll(() => expect(takeErrors().filter((e) => !/status of (400|401|403|404|409)/.test(e))).toEqual([]));
