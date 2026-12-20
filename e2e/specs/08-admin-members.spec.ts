import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { expectSql, sql, userId } from '../support/db';
import { register } from '../support/fixtures';
import { BASE, L, guest, session, takeErrors } from '../support/helpers';

const ADMIN = '09120000000';
const fa = (n: number) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const roleCount = async (phone: string, role: string) =>
  sql(`select count(*) from user_roles ur join roles r on r.id=ur.role_id where ur.user_id=${await userId(phone)} and r.role_key='${role}'`);

test('guards: guest → login; a plain user and an instructor are denied', async ({ browser }) => {
  const g = await guest(browser);
  await g.pg.goto('/admin/members');
  await g.pg.waitForURL(/\/login\?next=%2Fadmin%2Fmembers/);
  await g.ctx.close();
  for (const [phone, teacher] of [
    ['09900000003', false],
    ['09351112255', true],
  ] as const) {
    const { ctx, pg } = await session(browser, phone);
    await pg.goto('/admin');
    await expect(pg.getByText('حساب تو به بخش مدیریت دسترسی نداره').first()).toBeVisible();
    await expect(pg.getByRole('link', { name: 'پنل مدرس' })).toHaveCount(teacher ? 1 : 0);
    await ctx.close();
  }
});

test('members, users, roles and invites', async ({ browser }) => {
  test.setTimeout(240_000);
  const { ctx, pg } = await session(browser, ADMIN);
  const nav = pg.getByRole('navigation', { name: 'بخش‌های پنل' });
  const adminId = await userId(ADMIN);

  await test.step('account → admin; dashboard numbers and sidebar badge', async () => {
    await pg.goto('/account');
    await pg.getByRole('link', { name: 'پنل مدیریت' }).click();
    await pg.waitForURL(BASE + '/admin');
    await expect(pg.getByRole('heading', { name: 'پیشخوان', level: 1 })).toBeVisible();
    await expect(nav.getByRole('link', { name: /درخواست‌های عضویت/ })).toContainText('۶');
    await expect(pg.getByText('درخواست عضویت در انتظار').first()).toBeVisible();
    await expect(pg.locator('section[aria-labelledby="chart-t"] li')).toHaveCount(12);
    await pg.getByRole('button', { name: 'دوره‌ها', exact: true }).click();
    await expect(pg.getByRole('button', { name: 'دوره‌ها', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(pg.getByRole('heading', { name: 'رویدادهای نزدیک' })).toBeVisible();
  });

  await test.step('approve from the dashboard queue; the reject link focuses the reason', async () => {
    await pg.getByRole('button', { name: 'تأیید عضویت نگار عباسی' }).click();
    await expect(pg.getByText('عضویت نگار عباسی تأیید شد').first()).toBeVisible();
    await expect(nav.getByRole('link', { name: /درخواست‌های عضویت/ })).toContainText('۵');
    await expectSql(`select status, reviewed_by from memberships where user_id=${await userId('09355071903')}`, `approved|${adminId}`);
    await pg.getByRole('link', { name: 'رد درخواست رضا مقدم' }).click();
    await pg.waitForURL(/\/admin\/members\?id=\d+&reject=1/);
    await expect(pg.getByLabel(/^یادداشت/)).toBeFocused();
  });

  await test.step('members: profile detail, masked national code, a reject needs a reason', async () => {
    const det = pg.getByRole('complementary', { name: 'درخواست رضا مقدم' });
    await expect(det.getByText(/^09352406547( ✓)?$/)).toBeVisible();
    if (await det.getByRole('button', { name: 'نمایش' }).count()) {
      await det.getByRole('button', { name: 'نمایش' }).click();
      await expect(det.getByRole('button', { name: 'پنهان' })).toBeVisible();
    }
    await det.getByRole('button', { name: 'رد درخواست' }).click();
    await expect(det.getByText('برای رد، دلیل رو بنویس')).toBeVisible();
    await det.getByLabel(/^یادداشت/).fill('کد دانشجویی با دانشگاه نمی‌خونه');
    await det.getByRole('button', { name: 'رد درخواست' }).click();
    await expect(pg.getByText('درخواست رضا مقدم رد شد').first()).toBeVisible();
    await expectSql(`select status, admin_note from memberships where user_id=${await userId('09352406547')}`, 'rejected|کد دانشجویی با دانشگاه نمی‌خونه');
    await pg.getByRole('tab', { name: /ردشده/ }).click();
    await expect(pg.getByRole('button', { name: 'نمایش درخواست رضا مقدم' })).toBeVisible();
    await expect(pg.getByRole('complementary').getByText(/رد شده توسط مدیر/)).toBeVisible();
    await pg.getByRole('tab', { name: /در انتظار/ }).click();
    await expect(pg.locator('tbody tr')).toHaveCount(4);
  });

  await test.step('members: search, approve with a note, CSV export', async () => {
    await pg.getByLabel('جستجوی نام یا موبایل').fill('سینا');
    await expect(pg.locator('tbody tr')).toHaveCount(1);
    const det = pg.getByRole('complementary', { name: 'درخواست سینا رستمی' });
    await det.getByLabel(/^یادداشت/).fill('معرفی از طرف کمیتهٔ فنی');
    await det.getByRole('button', { name: 'تأیید عضویت' }).click();
    await expect(pg.getByText('عضویت سینا رستمی تأیید شد').first()).toBeVisible();
    await expectSql(`select status, admin_note from memberships where user_id=${await userId('09356035421')}`, 'approved|معرفی از طرف کمیتهٔ فنی');
    await pg.getByLabel('جستجوی نام یا موبایل').fill('');
    await expect(pg.locator('tbody tr')).toHaveCount(3);
    const download = pg.waitForEvent('download');
    await pg.getByRole('button', { name: 'خروجی Excel' }).click();
    const csv = readFileSync(await (await download).path(), 'utf8')
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter(Boolean);
    expect(csv[0].startsWith('نام,موبایل')).toBe(true);
    expect(csv).toHaveLength(4);
  });

  await test.step('users: grant a role with an end date, revoke it', async () => {
    await nav.getByRole('link', { name: 'کاربران و نقش‌ها' }).click();
    await pg.waitForURL(BASE + '/admin/users');
    await pg.getByLabel('جستجو', { exact: true }).fill('09900000002');
    await expect(pg.locator('tbody tr')).toHaveCount(1);
    await pg.getByRole('button', { name: /^نمایش ترانه/ }).click();
    const det = pg.getByRole('complementary', { name: /ترانه/ });
    await expect(det.getByText('نقشی نداره')).toBeVisible();
    await det.getByRole('button', { name: 'دادن نقش' }).click();
    const dlg = pg.getByRole('dialog', { name: 'دادن نقش' });
    await dlg.getByLabel('نقش').selectOption('content_editor');
    await dlg.getByText('تاریخ پایان داره').click();
    await dlg.getByRole('button', { name: 'دادن نقش' }).click();
    await expect(dlg.getByText('تاریخ پایان رو کامل انتخاب کن')).toBeVisible();
    const selects = dlg.locator('select');
    for (const i of [1, 2, 3]) await selects.nth(i).selectOption({ index: 1 });
    await dlg.getByRole('button', { name: 'دادن نقش' }).click();
    await expect(pg.getByText('نقش داده شد').first()).toBeVisible();
    await expect(det.getByText('دبیر محتوا')).toBeVisible();
    await expectSql(
      `select expires_at > now() from user_roles ur join roles r on r.id=ur.role_id where ur.user_id=${await userId('09900000002')} and r.role_key='content_editor'`,
      't',
    );
    await expect(pg.locator('tbody tr').first()).toContainText('دبیر محتوا');
    await det.getByRole('button', { name: 'گرفتن نقش دبیر محتوا' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'گرفتن نقش' }).click();
    await expect(det.getByText('نقشی نداره')).toBeVisible();
    expect(await roleCount('09900000002', 'content_editor')).toBe('0');
  });

  await test.step('users: deactivate and activate an account', async () => {
    await pg.getByLabel('جستجو', { exact: true }).fill('09900000008');
    await pg.getByRole('button', { name: /^نمایش هستی/ }).click();
    const det = pg.getByRole('complementary', { name: /هستی/ });
    await det.getByRole('button', { name: 'غیرفعال کردن حساب' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'غیرفعال کن' }).click();
    await expect(det.getByRole('button', { name: 'فعال کردن حساب', exact: true })).toBeVisible();
    await expectSql("select is_active from users where phone='09900000008'", 'f');
    await det.getByRole('button', { name: 'فعال کردن حساب', exact: true }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'فعال کن', exact: true }).click();
    await expect(det.getByRole('button', { name: 'غیرفعال کردن حساب' })).toBeVisible();
    await expectSql("select is_active from users where phone='09900000008'", 't');
  });

  await test.step('users: staff filter and role filter', async () => {
    await pg.getByLabel('جستجو', { exact: true }).fill('');
    await pg.getByText('فقط تیم انجمن').click();
    await expect(pg.locator('tbody tr').first()).toBeVisible();
    const n = Number(await sql('select count(distinct user_id) from user_roles where expires_at is null or expires_at > now()'));
    await expect(pg.getByText(new RegExp(`^${fa(n)} کاربر$`))).toBeVisible();
    await pg.getByLabel('نقش', { exact: true }).selectOption('instructor');
    await expect(pg.locator('tbody tr')).toHaveCount(Number(await sql("select count(*) from user_roles ur join roles r on r.id=ur.role_id where r.role_key='instructor'")));
  });

  await test.step('roles: edit the matrix, create and delete a role', async () => {
    const perm =
      "select count(*) from role_permissions rp join roles r on r.id=rp.role_id join permissions p on p.id=rp.permission_id where r.role_key='content_editor' and p.perm_key='members.view'";
    await pg.getByRole('link', { name: 'نقش‌ها و دسترسی‌ها' }).click();
    await pg.waitForURL(BASE + '/admin/users/roles');
    const box = pg.getByLabel('دبیر محتوا: مشاهدهٔ اطلاعات اعضا');
    await expect(box).not.toBeChecked();
    await box.check();
    await expect(pg.getByText('تغییر ذخیره‌نشده در: دبیر محتوا').first()).toBeVisible();
    await pg.getByRole('button', { name: 'ذخیرهٔ دسترسی‌ها' }).click();
    await expect(pg.getByText('دسترسی‌های «دبیر محتوا» ذخیره شد').first()).toBeVisible();
    await expectSql(perm, '1');
    await pg.getByLabel('دبیر محتوا: مشاهدهٔ اطلاعات اعضا').uncheck();
    await pg.getByRole('button', { name: 'ذخیرهٔ دسترسی‌ها' }).click();
    await expect(pg.getByText('تغییر ذخیره‌نشده')).toHaveCount(0);
    await expectSql(perm, '0');
    await expect(pg.getByLabel('مدیر ارشد: صدور گواهی'), 'the super admin keeps every permission').toBeDisabled();
    await pg.getByRole('button', { name: 'نقش جدید' }).click();
    const dlg = pg.getByRole('dialog', { name: 'نقش جدید' });
    await dlg.getByLabel(/^شناسه/).fill('Council Test');
    await dlg.getByLabel(/^نام فارسی/).fill('عضو شورا (تست)');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText(/^شناسه: با حرف/)).toBeVisible();
    await dlg.getByLabel(/^شناسه/).fill('council_test');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(pg.getByText('نقش ساخته شد').first()).toBeVisible();
    await pg.getByRole('button', { name: 'عضو شورا (تست)' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف نقش' }).click();
    await pg
      .getByRole('dialog', { name: /حذف بشه/ })
      .getByRole('button', { name: 'حذف' })
      .click();
    await expect(pg.getByText('نقش «عضو شورا (تست)» حذف شد').first()).toBeVisible();
    await expectSql("select count(*) from roles where role_key='council_test'", '0');
  });

  let link2 = '';
  await test.step('invites: an instructor with a speaker profile and a course; cancel it', async () => {
    await pg.getByRole('link', { name: 'دعوت‌نامه‌ها' }).click();
    await pg.waitForURL(BASE + '/admin/users/invites');
    await pg.getByRole('button', { name: 'دعوت مدرس / عضو تیم' }).click();
    const dlg = pg.getByRole('dialog', { name: 'دعوت مدرس / عضو تیم' });
    await dlg.getByRole('button', { name: 'ارسال دعوت' }).click();
    await expect(dlg.getByText('نام و نام خانوادگی رو کامل بنویس')).toBeVisible();
    await expect(dlg.getByText('شمارهٔ موبایل معتبر نیست')).toBeVisible();
    await dlg.getByLabel(/^نام و نام خانوادگی/).fill('تست دعوت مدرس');
    await dlg.getByLabel(/^شمارهٔ موبایل/).fill('۰۹۳۹۰۰۰۰۰۰۱');
    await dlg.getByLabel('عنوان نمایشی').fill('عضو هیئت علمی دانشکدهٔ برق');
    await dlg.getByText('مدارهای دیجیتال و FPGA با VHDL').click();
    await dlg.getByRole('button', { name: 'ارسال دعوت' }).click();
    await expect(pg.getByRole('dialog', { name: 'دعوت‌نامه فرستاده شد' })).toBeVisible();
    expect(await pg.getByLabel('لینک دعوت').inputValue()).toContain('/invite/');
    await pg.getByRole('dialog').getByRole('button', { name: 'باشه' }).click();
    await expect(pg.locator('tbody tr').first()).toContainText('تست دعوت مدرس');
    await expect(pg.locator('tbody tr').first()).toContainText('پروفایل مدرس: تست دعوت مدرس');
    await expectSql(
      "select i.phone, r.role_key, s.headline_fa from staff_invites i join roles r on r.id=i.role_id join speakers s on s.id=i.speaker_id where i.full_name_fa='تست دعوت مدرس'",
      '09390000001|instructor|عضو هیئت علمی دانشکدهٔ برق',
    );
    await expectSql(
      "select ci.can_edit from course_instructors ci join speakers s on s.id=ci.speaker_id join courses c on c.id=ci.course_id where s.full_name_fa='تست دعوت مدرس' and c.slug='digital-circuits-fpga-vhdl'",
      't',
    );
    await pg.getByRole('button', { name: 'لغو دعوت تست دعوت مدرس' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'لغو دعوت' }).click();
    await expect(pg.getByText('دعوت‌نامه لغو شد').first()).toBeVisible();
    await expect(pg.locator('tbody tr').first()).toContainText('منقضی شده');

    await pg.getByRole('button', { name: 'دعوت مدرس / عضو تیم' }).click();
    await dlg.getByLabel(/^نام و نام خانوادگی/).fill('تست دعوت دبیر');
    await dlg.getByLabel(/^شمارهٔ موبایل/).fill('09900000002');
    await dlg.getByLabel(/^نقش/).selectOption('content_editor');
    await expect(dlg.getByLabel('عنوان نمایشی')).toHaveCount(0);
    await dlg.getByRole('button', { name: 'ارسال دعوت' }).click();
    link2 = await pg.getByLabel('لینک دعوت').inputValue();
  });
  await ctx.close();

  await test.step('invites: someone else is refused, a guest is asked to log in, the invited number accepts', async () => {
    const other = await session(browser, '09900000003');
    await other.pg.goto(link2);
    await expect(other.pg.getByText('تست دعوت دبیر گرامی، خوش آمدید')).toBeVisible();
    await other.pg.getByRole('button', { name: 'می‌پذیرم' }).click();
    await expect(other.pg.getByText('این دعوت‌نامه برای شمارهٔ دیگری است')).toBeVisible();
    await other.ctx.close();
    const g = await guest(browser);
    await g.pg.goto(link2);
    await expect(g.pg.getByRole('link', { name: 'ورود با شمارهٔ دعوت‌شده' })).toBeVisible();
    await g.ctx.close();
    const ed = await session(browser, '09900000002');
    await ed.pg.goto(link2);
    await ed.pg.getByRole('button', { name: 'می‌پذیرم' }).click();
    await ed.pg.waitForURL(BASE + '/admin');
    await expect(ed.pg.getByRole('heading', { name: 'پیشخوان', level: 1 })).toBeVisible();
    // a content editor sees only what content.manage opens
    await expect(ed.pg.getByRole('navigation', { name: 'بخش‌های پنل' }).getByRole('link')).toHaveText([
      'پیشخوان',
      'اخبار و وبلاگ',
      'نشریه و پادکست',
      'مقاله‌های ارسالی',
      'گالری',
      'صفحه‌های سایت',
    ]);
    await expect(ed.pg.getByText('درخواست عضویت در انتظار')).toHaveCount(0);
    // and the member API stays closed to them
    expect(await ed.pg.evaluate(async () => (await fetch('/api/admin/memberships')).status)).toBe(403);
    await ed.pg.goto(link2);
    await expect(ed.pg.getByText('این دعوت‌نامه پیش‌تر پذیرفته شده است')).toBeVisible();
    await ed.ctx.close();
    expect(await roleCount('09900000002', 'content_editor')).toBe('1');
    await sql(`delete from user_roles where user_id=${await userId('09900000002')}`);
  });

  await test.step('mobile: no sideways scroll; the menu drawer', async () => {
    const m = await session(browser, ADMIN, { viewport: { width: 390, height: 844 } });
    for (const u of ['/admin', '/admin/members', '/admin/users', '/admin/users/roles', '/admin/users/invites']) {
      await m.pg.goto(u);
      await m.pg.waitForLoadState('networkidle');
      expect(await m.pg.evaluate(() => document.documentElement.scrollWidth), u).toBeLessThanOrEqual(391);
    }
    await m.pg.getByRole('button', { name: 'منوی پنل' }).click();
    const mnav = m.pg.getByRole('navigation', { name: 'بخش‌های پنل' });
    await expect(mnav).toBeInViewport();
    await mnav.getByRole('link', { name: /درخواست‌های عضویت/ }).click();
    await m.pg.waitForURL(BASE + '/admin/members');
    await expect(mnav).not.toBeInViewport();
    await m.ctx.close();
  });
});

test.afterAll(() => expect(takeErrors().filter((e) => !/status of (401|403|404|409)/.test(e))).toEqual([]));

test('a user asks to be deleted: the admin erases their personal data (the phone typed again to confirm)', async ({ browser }) => {
  const phone = '0939' + String(Date.now()).slice(-7);
  await (await register(phone, 'پرهام', 'حذفی', `del${phone}@example.com`)).dispose();
  const id = await userId(phone);
  const { ctx, pg } = await session(browser, ADMIN);
  await pg.goto(`/admin/users?id=${id}`);
  const detail = pg.getByRole('complementary', { name: 'پرهام حذفی' });
  await detail.getByRole('button', { name: 'حذف اطلاعات شخصی' }).click();
  const dlg = pg.getByRole('dialog', { name: 'اطلاعات شخصی این کاربر حذف بشه؟' });
  const go = dlg.getByRole('button', { name: 'حذف برای همیشه' });
  await expect(go).toBeDisabled();
  await L(dlg, 'برای تأیید، شمارهٔ موبایلش رو بنویس').fill(phone);
  await go.click();
  await expect(pg.getByText('اطلاعات شخصی کاربر حذف شد').first()).toBeVisible();
  await expectSql(`select phone, first_name_fa, last_name_fa, is_active from users where id=${id}`, `del-${id}|کاربر|حذف‌شده|f`);
  await expect(pg.getByText('اطلاعات شخصی این حساب به درخواست خودش حذف شده')).toBeVisible();
  await ctx.close();
});
