import { expect, test } from '@playwright/test';
import { eventId, expectSql, sql } from '../support/db';
import { BASE, LA as L, jdate, media, session, takeErrors } from '../support/helpers';

const ADMIN = '09120000000';
const TAG = String(Date.now()).slice(-6);
const LONG_BIO = 'دانشجوی مهندسی برق که در کارگاه‌ها و رویدادهای شاخه فعال است. '.repeat(8) + 'پایان معرفی آزمونی.';

/** Status and HTML of a public page as a guest sees it (after the site rebuilt its cache). */
async function publicPage(path: string) {
  const r = await fetch(BASE + path);
  return { status: r.status, html: await r.text() };
}

test('content panel: posts, site pages, publications, gallery, elections', async ({ browser }) => {
  test.setTimeout(300_000);
  const { ctx, pg } = await session(browser, ADMIN);
  const toast = (t: string) => expect(pg.getByText(t).first()).toBeVisible();
  const voltage = await sql("select id from publications where slug='voltage'");
  const jaryan = await sql("select id from publications where slug='jaryan'");
  let CAT = '';
  let EID = '';

  await test.step('posts: categories (validation, add, rename)', async () => {
    await pg.goto('/admin/posts');
    await expect(pg.getByRole('navigation', { name: 'بخش‌های پنل' }).getByRole('link', { name: 'اخبار و وبلاگ' })).toHaveAttribute('aria-current', 'page');
    await pg.getByRole('button', { name: 'دسته‌بندی‌ها' }).click();
    const dlg = pg.getByRole('dialog');
    await dlg.getByRole('button', { name: 'افزودن' }).click();
    await expect(dlg.getByText('حداقل دو حرف')).toBeVisible();
    await L(dlg, 'نام').fill('دستهٔ آزمون');
    await L(dlg, 'نامک (slug)').fill('test cat');
    await dlg.getByRole('button', { name: 'افزودن' }).click();
    await expect(dlg.getByText('نامک:')).toBeVisible();
    await L(dlg, 'نامک (slug)').fill(`test-cat-${TAG}`);
    await dlg.getByRole('button', { name: 'افزودن' }).click();
    await toast('دسته‌بندی اضافه شد');
    CAT = await sql("select id from post_categories where name_fa='دستهٔ آزمون'");
    await expectSql(`select post_type from post_categories where id=${CAT}`, 'news');
    await dlg.getByRole('button', { name: 'ویرایش دستهٔ آزمون' }).click();
    await L(dlg, 'نام').fill('دستهٔ آزمون ۲');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('دسته‌بندی ذخیره شد');
    await expectSql(`select name_fa from post_categories where id=${CAT}`, 'دستهٔ آزمون ۲');
    await dlg.getByText('بستن', { exact: true }).click();
  });

  let PID = '';
  let slug = '';
  await test.step('posts: a news post with tags, scheduled (not public yet), then published now', async () => {
    await pg.goto('/admin/posts/new');
    await pg.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' }).click();
    await expect(pg.getByText('عنوان حداقل سه حرف').first()).toBeVisible();
    await expect(pg.getByText('متن مطلب خالیه').first()).toBeVisible();
    await L(pg, 'عنوان').fill(`آزمون پنل خبر ${TAG}`);
    await L(pg, 'خلاصه').fill('خلاصهٔ آزمون برای کارت');
    await pg.locator('[contenteditable="true"]').first().click();
    await pg.keyboard.type('متن خبر آزمونی با چند کلمه.');
    await pg.getByLabel('دسته‌بندی').selectOption({ label: 'دستهٔ آزمون ۲' });
    const tags = pg.getByLabel('برچسب‌ها');
    await tags.fill('هوش مصنوعی');
    await tags.press('Enter');
    await tags.fill('آزمون، تبریز,'); // Persian and Latin commas both split
    await expect(pg.getByText('#آزمون').first()).toBeVisible();
    await expect(pg.getByText('#تبریز').first()).toBeVisible();
    await pg.getByRole('button', { name: 'حذف برچسب تبریز' }).click();
    await expect(pg.getByText('#تبریز')).toHaveCount(0);
    const ev = await eventId('ai-in-power-systems-1405');
    await pg.getByLabel('رویداد مرتبط').selectOption(ev);
    await pg.getByLabel('وضعیت').selectOption('scheduled');
    await pg.getByRole('button', { name: 'ذخیره و زمان‌بندی' }).click();
    await expect(pg.getByText('برای زمان‌بندی یه زمان در آینده لازمه').first()).toBeVisible();
    await pg.getByLabel('زمان انتشار — تاریخ').fill(jdate(2));
    await pg.getByLabel('زمان انتشار — ساعت').fill('10:00');
    await pg.getByRole('button', { name: 'ذخیره و زمان‌بندی' }).click();
    await toast('زمان‌بندی شد برای');
    await expect(pg).toHaveURL(/\/admin\/posts\/\d+$/);
    PID = pg.url().split('/').pop()!;
    await expectSql(
      `select status, category_id, related_event_id, (published_at > now()), extract(hour from published_at at time zone 'Asia/Tehran') from posts where id=${PID}`,
      `scheduled|${CAT}|${ev}|t|10`,
    );
    await expectSql(`select string_agg(t.name_fa, ',' order by t.name_fa) from post_tags pt join tags t on t.id=pt.tag_id where pt.post_id=${PID}`, 'آزمون,هوش مصنوعی');
    slug = await sql(`select slug from posts where id=${PID}`);
    expect((await publicPage('/news/' + encodeURIComponent(slug))).status, 'a scheduled post is not public yet').toBe(404);

    await pg.goto('/admin/posts?status=scheduled');
    await expect(pg.locator('tbody tr').filter({ hasText: `آزمون پنل خبر ${TAG}` })).toContainText('زمان‌بندی‌شده');
    await pg.getByRole('button', { name: /^پیش‌نویس/ }).click();
    await expect(pg.locator('tbody tr').filter({ hasText: `آزمون پنل خبر ${TAG}` })).toHaveCount(0);
    await pg.goto(`/admin/posts?type=news&category=test-cat-${TAG}`);
    await expect(pg.locator('tbody tr')).toHaveCount(1);
    await pg
      .locator('tbody tr')
      .first()
      .getByRole('link', { name: /^ویرایش/ })
      .click();
    await expect(pg).toHaveURL(new RegExp(`/admin/posts/${PID}$`));
    await expect(pg.getByRole('button', { name: 'ذخیره و زمان‌بندی' })).toBeDisabled();
    await pg.getByLabel('وضعیت').selectOption('published');
    await pg.getByLabel('زمان انتشار — تاریخ').fill('');
    await pg.getByLabel('زمان انتشار — ساعت').fill('');
    await expect(pg.getByText('تغییرات ذخیره نشده').first()).toBeVisible();
    await pg.getByRole('button', { name: 'انتشار' }).click();
    await toast('مطلب منتشر شد');
    await expectSql(`select status, published_at <= now() from posts where id=${PID}`, 'published|t');
    await expect(pg.getByRole('link', { name: 'مشاهده در سایت' })).toBeVisible();
    await expect
      .poll(
        async () => {
          const p = await publicPage('/news/' + encodeURIComponent(slug));
          return p.status === 200 && p.html.includes('متن خبر آزمونی');
        },
        { timeout: 15_000 },
      )
      .toBe(true);
  });

  await test.step('posts: English tab, slug conflict, delete; delete the category', async () => {
    await pg.getByRole('button', { name: 'English' }).click();
    await L(pg, 'Title').fill('Panel test');
    await expect(pg.getByRole('button', { name: 'ذخیرهٔ تغییرات' })).toBeEnabled();
    await pg.getByLabel('نامک (slug)').fill(await sql(`select slug from posts where id<>${PID} order by id limit 1`));
    await pg.getByRole('button', { name: 'ذخیرهٔ تغییرات' }).click();
    await expect(pg.getByText('این نامک قبلاً استفاده شده است').first()).toBeVisible();
    await pg.getByLabel('نامک (slug)').fill(slug);
    await pg.getByRole('button', { name: 'ذخیرهٔ تغییرات' }).click();
    await toast('تغییرات ذخیره شد');
    await expectSql(`select title_en from posts where id=${PID}`, 'Panel test');
    await pg.getByRole('button', { name: 'حذف مطلب' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await expect(pg).toHaveURL(/\/admin\/posts$/);
    await toast('مطلب حذف شد');
    await expectSql(`select count(*) from posts where id=${PID}`, '0');
    await pg.getByRole('button', { name: 'دسته‌بندی‌ها' }).click();
    const dlg = pg.getByRole('dialog');
    await dlg.getByRole('button', { name: 'حذف دستهٔ آزمون ۲' }).click();
    await dlg.getByRole('button', { name: 'حذف شود' }).click();
    await toast('دسته‌بندی حذف شد');
    await expectSql(`select count(*) from post_categories where id=${CAT}`, '0');
    await dlg.getByText('بستن', { exact: true }).click();
  });

  await test.step('site: team member add (validation, photo), reorder, edit (audited), delete', async () => {
    await pg.goto('/admin/site');
    await pg.getByRole('button', { name: 'عضو جدید' }).click();
    let dlg = pg.getByRole('dialog');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('«نام و نام خانوادگی» رو وارد کن.')).toBeVisible();
    await L(dlg, 'نام و نام خانوادگی').fill('عضو آزمون');
    await L(dlg, 'بخش').selectOption({ label: 'دبیرها' });
    await L(dlg, 'سمت').fill('دبیر آزمون');
    await L(dlg, 'ایمیل').fill('bad');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('ایمیل درست نیست')).toBeVisible();
    await L(dlg, 'ایمیل').fill('t@example.com');
    await L(dlg, 'لینکدین').fill('linkedin.com/in/x');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('نشانی باید با http یا https شروع بشه')).toBeVisible();
    await L(dlg, 'لینکدین').fill('https://linkedin.com/in/x');
    await dlg.locator('summary', { hasText: 'نسخهٔ انگلیسی' }).click();
    await L(dlg, 'Full name').fill('Test Member');
    await dlg.locator('input[type=file][aria-label="عکس"]').setInputFiles(media('g0.jpg'));
    await expect(dlg.getByRole('button', { name: 'تغییر' })).toBeVisible({ timeout: 15_000 });
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('عضو اضافه شد');
    const TM = await sql("select id from team_members where full_name_fa='عضو آزمون'");
    await expectSql(
      `select g.slug, m.email, m.full_name_en, m.photo_url like 'http%' from team_members m join team_groups g on g.id = m.group_id where m.id=${TM}`,
      'secretary|t@example.com|Test Member|t',
    );
    const rows = pg.locator('h3', { hasText: 'دبیرها' }).locator('xpath=..').locator('tbody tr');
    await expect(rows.filter({ hasText: 'عضو آزمون' })).toHaveCount(1);
    const n = await rows.count();
    await expect(rows.nth(n - 1)).toContainText('عضو آزمون');
    await rows
      .nth(n - 1)
      .getByRole('button', { name: 'بالاتر' })
      .click();
    await expect(rows.nth(n - 2)).toContainText('عضو آزمون');
    await expect
      .poll(async () =>
        (await sql("select string_agg(m.id::text, ',' order by m.sort_order, m.id) from team_members m join team_groups g on g.id = m.group_id where g.slug='secretary'"))
          .split(',')
          .at(-2),
      )
      .toBe(TM);
    await rows
      .nth(n - 2)
      .getByRole('button', { name: 'ویرایش عضو' })
      .click();
    dlg = pg.getByRole('dialog');
    await expect(L(dlg, 'نام و نام خانوادگی')).toHaveValue('عضو آزمون');
    await L(dlg, 'کمیته').fill('کمیتهٔ آزمون');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('تغییرات ذخیره شد');
    await expectSql(`select committee_fa from team_members where id=${TM}`, 'کمیتهٔ آزمون');
    await expectSql(`select count(*) from audit_logs where action='team.update' and entity_id=${TM}`, '1');
    await rows.filter({ hasText: 'عضو آزمون' }).getByRole('button', { name: 'حذف عضو' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await toast('عضو حذف شد');
    await expectSql(`select count(*) from team_members where id=${TM}`, '0');
  });

  await test.step('site: team sections (add, a member moved in, shown on /about, not deleted while it has members); bios', async () => {
    await pg.goto('/admin/site');
    const box = pg.locator('section', { has: pg.getByRole('heading', { name: 'بخش‌ها' }) });
    await box.getByRole('button', { name: 'بخش جدید' }).click();
    let dlg = pg.getByRole('dialog');
    await L(dlg, 'عنوان').fill('کمیتهٔ آزمون');
    await L(dlg, 'شناسه').fill('Test Committee');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('شناسه فقط حروف کوچک انگلیسی، عدد و خط تیره')).toBeVisible();
    await L(dlg, 'شناسه').fill(`test-${TAG}`);
    await L(dlg, 'یک خط توضیح').fill('بخشی برای آزمون');
    await L(dlg, 'نشانی لینک').fill('/contact');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('هم متن و هم نشانی لازمه')).toBeVisible();
    await L(dlg, 'متن لینک کنار عنوان').fill('تماس');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('بخش اضافه شد');
    const G = await sql(`select id from team_groups where slug='test-${TAG}'`);

    // a member goes into it: the members box offers the new section at once
    await pg.getByRole('button', { name: 'عضو جدید' }).click();
    dlg = pg.getByRole('dialog');
    await L(dlg, 'نام و نام خانوادگی').fill('عضو بخش آزمون');
    await L(dlg, 'بخش').selectOption({ label: 'کمیتهٔ آزمون' });
    await L(dlg, 'سمت').fill('عضو');
    await L(dlg, 'معرفی کوتاه').fill(LONG_BIO);
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('عضو اضافه شد');
    await expect(box.locator('tbody tr').filter({ hasText: 'کمیتهٔ آزمون' })).toContainText('۱');

    await expect.poll(async () => (await publicPage('/about')).html.includes('بخشی برای آزمون'), { timeout: 20_000 }).toBe(true);
    const about = await ctx.newPage();
    await about.goto(`/about#test-${TAG}`);
    const sec = about.locator(`section#test-${TAG}`);
    await expect(sec.getByRole('heading', { name: 'کمیتهٔ آزمون' })).toBeVisible();
    await expect(sec.getByRole('link', { name: 'تماس' })).toHaveAttribute('href', '/contact');
    await expect(sec.locator('strong', { hasText: 'عضو بخش آزمون' })).toBeVisible();
    // a long introduction: three lines on the card, all of it behind «بیشتر»; a short one has no button
    await sec.getByRole('button', { name: /بیشتر.*عضو بخش آزمون/ }).click();
    const bio = about.getByRole('dialog', { name: 'عضو بخش آزمون' });
    await expect(bio).toContainText('پایان معرفی آزمونی');
    await bio.getByRole('button', { name: 'بستن' }).click();
    await expect(bio).toBeHidden();
    const short = about.locator('li', { hasText: 'حسین مرادی' });
    await expect(short.getByText('زیرساخت و سایت شاخه با اونه')).toBeVisible();
    await expect(short.getByRole('button', { name: /بیشتر/ })).toHaveCount(0);
    await about.close();

    // a section with members isn't deleted
    await expect(box.locator('tbody tr').filter({ hasText: 'کمیتهٔ آزمون' }).getByRole('button', { name: 'حذف بخش' })).toBeDisabled();
    const r = await pg.evaluate(async (id) => {
      const c = decodeURIComponent(document.cookie.match(/(?:^|; )(?:__Host-)?csrf_token=([^;]+)/)?.[1] ?? '');
      const r = await fetch(`/api/admin/team-groups/${id}`, { method: 'DELETE', headers: { 'X-CSRF-Token': c } });
      return [r.status, (await r.json()).code];
    }, G);
    expect(r).toEqual([409, 'group_has_members']);
    await expectSql(`select count(*) from team_groups where id=${G}`, '1');

    // emptied, it goes
    await pg.locator('tbody tr').filter({ hasText: 'عضو بخش آزمون' }).getByRole('button', { name: 'حذف عضو' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await toast('عضو حذف شد');
    await box.locator('tbody tr').filter({ hasText: 'کمیتهٔ آزمون' }).getByRole('button', { name: 'حذف بخش' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await toast('بخش حذف شد');
    await expectSql(`select count(*) from team_groups where id=${G}`, '0');
  });

  await test.step('site: sponsors (one in use cannot be deleted, not even through the API)', async () => {
    await pg.getByRole('button', { name: 'حامیان' }).click();
    await expect(pg).toHaveURL(/tab=sponsors/);
    const used = pg.locator('tbody tr').filter({ hasText: await sql('select s.name_fa from sponsors s join event_sponsors e on e.sponsor_id=s.id limit 1') });
    await expect(used.getByRole('button', { name: 'حذف حامی' })).toBeDisabled();
    await pg.getByRole('button', { name: 'حامی جدید' }).click();
    const dlg = pg.getByRole('dialog');
    await L(dlg, 'نام').fill('حامی آزمون');
    await L(dlg, 'سطح حمایت').selectOption('silver');
    await L(dlg, 'وب‌سایت').fill('https://example.com');
    await expect(dlg.getByRole('switch')).toBeChecked();
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('حامی اضافه شد');
    await expectSql("select tier, is_active, website from sponsors where name_fa='حامی آزمون'", 'silver|t|https://example.com');
    const row = pg.locator('tbody tr').filter({ hasText: 'حامی آزمون' });
    await expect(row).toContainText('نقره‌ای');
    await expect(row).toContainText('فعال');
    await row.getByRole('button', { name: 'حذف حامی' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await toast('حامی حذف شد');
    const sid = await sql('select sponsor_id from event_sponsors limit 1');
    const r = await pg.evaluate(async (sid) => {
      const c = decodeURIComponent(document.cookie.match(/(?:^|; )(?:__Host-)?csrf_token=([^;]+)/)?.[1] ?? '');
      const r = await fetch(`/api/admin/sponsors/${sid}`, { method: 'DELETE', headers: { 'X-CSRF-Token': c } });
      return [r.status, (await r.json()).code];
    }, sid);
    expect(r).toEqual([409, 'sponsor_in_use']);
  });

  await test.step('site: banner rules (countdown only for some kinds, links, dates)', async () => {
    await pg.getByRole('button', { name: 'بنر صفحهٔ اول' }).click();
    await pg.getByRole('button', { name: 'بنر جدید' }).click();
    const dlg = pg.getByRole('dialog');
    await expect(L(dlg, 'اولویت')).toHaveValue('100');
    await expect(dlg.getByLabel('شمارش معکوس تا — تاریخ')).toBeVisible();
    await L(dlg, 'نوع بنر').selectOption('release');
    await expect(dlg.getByLabel('شمارش معکوس تا — تاریخ')).toHaveCount(0);
    await L(dlg, 'عنوان').fill(`بنر آزمون ${TAG}`);
    await L(dlg, 'متن دکمه').fill('بخوان');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('دکمه لینک نداره')).toBeVisible();
    await L(dlg, 'لینک دکمه').fill('events');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('لینک باید آدرس کامل')).toBeVisible();
    await L(dlg, 'لینک دکمه').fill('/news');
    await dlg.getByLabel('نمایش از — تاریخ').fill(jdate(5));
    await dlg.getByLabel('نمایش از — ساعت').fill('09:00');
    await dlg.getByLabel('نمایش تا — تاریخ').fill(jdate(1));
    await dlg.getByLabel('نمایش تا — ساعت').fill('09:00');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('پایان نمایش باید بعد از شروعش باشه')).toBeVisible();
    await dlg.getByLabel('نمایش تا — تاریخ').fill('');
    await dlg.getByLabel('نمایش تا — ساعت').fill('');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('بنر اضافه شد');
    await expectSql(`select kind, countdown_to is null, link_url, priority from banners where title_fa='بنر آزمون ${TAG}'`, 'release|t|/news|100');
    const row = pg.locator('tbody tr').filter({ hasText: `بنر آزمون ${TAG}` });
    await expect(row).toContainText('زمان‌بندی‌شده');
    await row.getByRole('button', { name: 'حذف بنر' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await toast('بنر حذف شد');
  });

  await test.step('publications: an issue with its PDF, a duplicate number; an episode with its audio length', async () => {
    await pg.goto('/admin/publications');
    const mag = pg.locator('tbody tr').filter({ hasText: 'ولتاژ' });
    await expect(mag.getByRole('button', { name: 'حذف نشریه' })).toBeDisabled();
    await mag.getByRole('link', { name: 'شماره‌ها' }).click();
    await expect(pg).toHaveURL(new RegExp(`/admin/publications/${voltage}$`));
    await pg.getByRole('button', { name: 'شماره جدید' }).click();
    let dlg = pg.getByRole('dialog');
    await L(dlg, 'شمارهٔ نشریه').fill('۹۹');
    await L(dlg, 'عنوان').fill('شمارهٔ آزمون');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('«فایل PDF» رو آپلود کن.')).toBeVisible();
    await dlg.locator('input[type=file][aria-label="فایل PDF"]').setInputFiles(media('issue.pdf'));
    await expect(dlg.locator('a', { hasText: '.pdf' })).toBeVisible({ timeout: 15_000 });
    await L(dlg, 'وضعیت').selectOption('published');
    await L(dlg, 'تعداد صفحه').fill('12');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('شماره اضافه شد');
    await expectSql(
      "select issue_number, status, page_count, published_at = (now() at time zone 'Asia/Tehran')::date, pdf_url like 'http%.pdf' from publication_issues where title_fa='شمارهٔ آزمون'",
      '99|published|12|t|t',
    );
    await expect(pg.locator('tbody tr').first()).toContainText('شمارهٔ ۹۹');
    await pg.getByRole('button', { name: 'شماره جدید' }).click();
    dlg = pg.getByRole('dialog');
    await L(dlg, 'شمارهٔ نشریه').fill('99');
    await L(dlg, 'عنوان').fill('شمارهٔ آزمون دوم');
    await dlg.locator('input[type=file][aria-label="فایل PDF"]').setInputFiles(media('issue.pdf'));
    await expect(dlg.locator('a', { hasText: '.pdf' })).toBeVisible({ timeout: 15_000 });
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('شمارهٔ ۹۹ قبلاً ثبت شده')).toBeVisible();
    await dlg.getByRole('button', { name: 'انصراف' }).click();
    await pg.locator('tbody tr').filter({ hasText: 'شمارهٔ آزمون' }).getByRole('button', { name: 'حذف شماره' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await toast('شماره حذف شد');

    await pg.goto(`/admin/publications/${jaryan}`);
    await pg.getByRole('button', { name: 'قسمت جدید' }).click();
    dlg = pg.getByRole('dialog');
    await L(dlg, 'شمارهٔ قسمت').fill('77');
    await L(dlg, 'عنوان').fill('قسمت آزمون');
    await dlg.locator('input[type=file][aria-label="فایل صوتی"]').setInputFiles(media('ep.mp3'));
    await expect(L(dlg, 'مدت (ثانیه)'), 'the length is read by the browser').toHaveValue('7', { timeout: 15_000 });
    await expect(dlg.locator('a', { hasText: '.mp3' })).toBeVisible({ timeout: 15_000 });
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('قسمت اضافه شد');
    await expectSql("select episode_number, duration_seconds, status, published_at is null from podcast_episodes where title_fa='قسمت آزمون'", '77|7|draft|t');
    await pg.locator('tbody tr').filter({ hasText: 'قسمت آزمون' }).getByRole('button', { name: 'حذف قسمت' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await toast('قسمت حذف شد');
  });

  await test.step('gallery: album, multi-upload (bad files reported), cover, order, caption, delete, publish', async () => {
    const kicad = await eventId('kicad-pcb-workshop');
    await pg.goto('/admin/gallery');
    await pg.getByRole('button', { name: 'آلبوم جدید' }).click();
    let dlg = pg.getByRole('dialog');
    await L(dlg, 'عنوان آلبوم').fill('آلبوم آزمون');
    await L(dlg, 'تاریخ').fill('1405/13/01');
    await dlg.getByRole('button', { name: 'ساخت و افزودن عکس' }).click();
    await expect(dlg.getByText('تاریخ مثل ۱۴۰۵/۰۹/۱۴')).toBeVisible();
    await L(dlg, 'تاریخ').fill('1405/09/01');
    await L(dlg, 'رویداد مرتبط').selectOption(kicad);
    await dlg.getByRole('button', { name: 'ساخت و افزودن عکس' }).click();
    await expect(pg).toHaveURL(/\/admin\/gallery\/\d+$/);
    const AID = pg.url().split('/').pop()!;
    await expectSql(`select status, event_id, taken_at from gallery_albums where id=${AID}`, `draft|${kicad}|2026-11-22`);
    await pg.locator('input[type=file][aria-label="انتخاب عکس‌ها"]').setInputFiles(['g0.jpg', 'g1.jpg', 'cover.jpg', 'bad.png', 'issue.pdf'].map(media));
    await expect(pg.getByText('این‌ها آپلود نشدن')).toContainText('issue.pdf');
    await toast('۳ عکس آپلود شد');
    await expect(pg.getByText('این‌ها آپلود نشدن')).toContainText('bad.png');
    const grid = pg.locator('section[aria-labelledby="photos-t"] ul > li');
    await expect(grid.locator('img')).toHaveCount(3, { timeout: 20_000 });
    await expect(pg.getByText('در حال پردازش')).toHaveCount(0);
    const order = async () => (await sql(`select string_agg(id::text, ',' order by sort_order, id) from gallery_photos where album_id=${AID}`)).split(',');
    const photos = await order();
    expect(photos).toHaveLength(3);
    await expectSql(`select count(*) from gallery_photos where album_id=${AID} and status='ready'`, '3');
    await expect(pg.getByRole('button', { name: 'تعیین کاور' })).toBeDisabled();
    await pg.getByLabel('انتخاب عکس ۲').check();
    await pg.getByRole('button', { name: 'تعیین کاور' }).click();
    await toast('کاور آلبوم عوض شد');
    await expectSql(`select a.cover_url = p.url_medium from gallery_albums a join gallery_photos p on p.id=${photos[1]} where a.id=${AID}`, 't');
    await expect(grid.nth(1).getByText('کاور', { exact: true })).toBeVisible();
    await grid.nth(2).hover();
    await grid.nth(2).getByRole('button', { name: 'جلوتر' }).click();
    await expect.poll(order).toEqual([photos[0], photos[2], photos[1]]);
    await grid.nth(0).hover();
    await pg.getByRole('button', { name: 'توضیح عکس ۱' }).click();
    dlg = pg.getByRole('dialog');
    await L(dlg, 'توضیح').fill('عکس آزمون');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(grid.nth(0).getByText('عکس آزمون')).toBeVisible();
    await expectSql(`select caption_fa from gallery_photos where id=${photos[0]}`, 'عکس آزمون');

    await pg.getByLabel('انتخاب عکس ۳').check();
    await pg.getByRole('button', { name: /حذف انتخاب‌شده‌ها/ }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await toast('۱ عکس حذف شد');
    await expect(grid.locator('img')).toHaveCount(2);
    expect(await sql(`select cover_url is null from gallery_albums where id=${AID}`), 'removing the cover photo clears the cover').toBe('t');

    // videos: a link on Aparat (a wrong link is refused) and an MP4 uploaded here
    await pg.getByRole('button', { name: 'افزودن ویدیو' }).click();
    dlg = pg.getByRole('dialog');
    await L(dlg, 'لینک ویدیو در آپارات').fill('https://example.com/v/abc12');
    await dlg.getByRole('button', { name: 'افزودن', exact: true }).click();
    await expect(dlg.getByText('این لینک ویدیوی آپارات نیست')).toBeVisible();
    await L(dlg, 'لینک ویدیو در آپارات').fill('https://www.aparat.com/v/Ab3dE');
    await L(dlg, 'توضیح').fill('ویدیوی آپارات آزمون');
    await dlg.getByRole('button', { name: 'افزودن', exact: true }).click();
    await toast('ویدیو اضافه شد');
    await pg.getByRole('button', { name: 'افزودن ویدیو' }).click();
    dlg = pg.getByRole('dialog');
    await dlg.getByRole('button', { name: 'فایل MP4' }).click();
    await dlg.locator('input[type=file][aria-label="فایل ویدیو"]').setInputFiles(media('lesson.mp4'));
    await expect(dlg.getByRole('button', { name: 'تغییر' }).first()).toBeVisible({ timeout: 30_000 });
    await dlg.getByRole('button', { name: 'افزودن', exact: true }).click();
    await toast('ویدیو اضافه شد');
    await expectSql(
      `select string_agg(media_type || ':' || coalesce(aparat_hash, ''), ',' order by sort_order) from gallery_photos where album_id=${AID}`,
      'photo:,photo:,aparat:Ab3dE,video:',
    );
    await expect(grid.getByText('آپارات', { exact: true })).toBeVisible();

    await pg.getByRole('switch', { name: 'منتشر شده' }).check();
    await L(pg, 'نامک (slug)').fill('bad slug!');
    await pg.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await expect(pg.getByText('فقط حروف، عدد و خط تیره').first()).toBeVisible();
    await L(pg, 'نامک (slug)').fill(`test-album-${TAG}`);
    await pg.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await toast('آلبوم منتشر شد');
    await expectSql(`select status, slug from gallery_albums where id=${AID}`, `published|test-album-${TAG}`);
    await expect(pg.getByRole('link', { name: 'صفحهٔ عمومی' })).toBeVisible();
    await expect
      .poll(
        async () => {
          const p = await publicPage(`/gallery/test-album-${TAG}`);
          return p.status === 200 && p.html.includes('آلبوم آزمون');
        },
        { timeout: 15_000 },
      )
      .toBe(true);
    // the public album: video tiles, our MP4 in a <video>, Aparat's own player in a frame
    const pub = await ctx.newPage();
    await pub.goto(`/gallery/test-album-${TAG}`);
    await pub.getByRole('button', { name: /پخش ویدیو ۳/ }).click();
    const viewer = pub.getByRole('dialog', { name: 'ویدیو ۳ از ۴' });
    await expect(viewer.locator('iframe')).toHaveAttribute('src', 'https://www.aparat.com/video/video/embed/videohash/Ab3dE/vt/frame');
    await expect(viewer.getByRole('link', { name: 'در آپارات' })).toHaveAttribute('href', 'https://www.aparat.com/v/Ab3dE');
    await viewer.getByRole('button', { name: 'بعدی' }).click();
    const player = pub.getByRole('dialog', { name: 'ویدیو ۴ از ۴' }).locator('video');
    await expect(player).toHaveAttribute('src', /\/files\/clips\/.+\.mp4$/);
    await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.readyState >= 1 && v.duration > 0)).toBe(true); // the file loads and plays
    await pub.close();
    await pg.getByRole('button', { name: 'حذف آلبوم' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await expect(pg).toHaveURL(/\/admin\/gallery$/);
    await toast('آلبوم حذف شد');
    await expectSql(`select count(*) from gallery_photos where album_id=${AID}`, '0');
  });

  const [s1, s2] = [jdate(3), jdate(4)];
  await test.step('elections: create (rules), candidates, review a self-applied one, open', async () => {
    await pg.goto('/admin/elections');
    await pg.getByRole('button', { name: 'انتخابات جدید' }).click();
    const dlg = pg.getByRole('dialog');
    await L(dlg, 'عنوان').fill(`انتخابات آزمون ${TAG}`);
    await L(dlg, 'تعداد کرسی').fill('1');
    await L(dlg, 'حداکثر انتخاب هر رأی‌دهنده').fill('2');
    await dlg.getByLabel('شروع رأی‌گیری — تاریخ').fill(s1);
    await dlg.getByLabel('شروع رأی‌گیری — ساعت').fill('09:00');
    await dlg.getByLabel('پایان رأی‌گیری — تاریخ').fill(s2);
    await dlg.getByLabel('پایان رأی‌گیری — ساعت').fill('09:00');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('تعداد انتخاب هر نفر نباید از تعداد کرسی‌ها بیشتر باشه')).toBeVisible();
    await L(dlg, 'حداکثر انتخاب هر رأی‌دهنده').fill('1');
    await dlg.getByLabel('پایان ثبت‌نام نامزدها — تاریخ').fill(s2);
    await dlg.getByLabel('پایان ثبت‌نام نامزدها — ساعت').fill('10:00');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('ثبت‌نام نامزدها باید قبل از شروع رأی‌گیری تموم بشه')).toBeVisible();
    await dlg.getByLabel('پایان ثبت‌نام نامزدها — تاریخ').fill('');
    await dlg.getByLabel('پایان ثبت‌نام نامزدها — ساعت').fill('');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(pg).toHaveURL(/\/admin\/elections\/\d+$/);
    EID = pg.url().split('/').pop()!;
    await expectSql(
      `select status, seats, max_choices, members_only, extract(hour from voting_starts_at at time zone 'Asia/Tehran') from elections where id=${EID}`,
      'draft|1|1|t|9',
    );
    await expect(pg.getByText('پیش‌نویس').first()).toBeVisible();
    await expect(pg.getByRole('link', { name: 'صفحهٔ عمومی' })).toHaveCount(0);
    for (const name of ['نامزد آزمون یک', 'نامزد آزمون دو']) {
      await pg.getByRole('button', { name: 'نامزد جدید' }).click();
      const c = pg.getByRole('dialog');
      await L(c, 'نام و نام خانوادگی').fill(name);
      await L(c, 'سال ورود').fill('1300');
      await c.getByRole('button', { name: 'ذخیره' }).click();
      await expect(c.getByText('سال ورود باید شمسی باشه')).toBeVisible();
      await L(c, 'سال ورود').fill('1402');
      await L(c, 'رشته').fill('مهندسی برق');
      await c.getByRole('button', { name: 'ذخیره' }).click();
      await toast('نامزد اضافه شد');
    }
    await expectSql(`select string_agg(status, ',') from election_candidates where election_id=${EID}`, 'approved,approved');
    // a self-applied (pending) candidate, as from the site
    const uid = await sql("select user_id from memberships where status='approved' order by id limit 1");
    await sql(`insert into election_candidates (election_id, user_id, full_name_fa, status) values (${EID}, ${uid}, 'نامزد آزمون سه', 'pending')`);
    await pg.reload();
    const r3 = pg.locator('tbody tr').filter({ hasText: 'نامزد آزمون سه' });
    await expect(r3).toContainText('در انتظار بررسی');
    await r3.getByRole('button', { name: 'رد نامزد آزمون سه' }).click();
    await toast('نامزد آزمون سه رد شد');
    await expect(r3).toContainText('ردشده');
    await r3.getByRole('button', { name: 'برنامه‌های نامزد آزمون سه' }).click();
    await expect(pg.getByRole('dialog').getByText('برنامه‌ای ننوشته.')).toBeVisible();
    await pg.getByRole('dialog').getByText('بستن', { exact: true }).click();
    await pg.getByRole('button', { name: 'باز کردن روی سایت' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'باز شود' }).click();
    await toast('انتخابات روی سایت باز شد');
    await expectSql(`select status from elections where id=${EID}`, 'candidacy');
    await expect(pg.getByText('باز؛ منتظر شروع').first()).toBeVisible();
  });

  await test.step('elections: voting starts, rules freeze, extend, close early, a tie, publish', async () => {
    await sql(`update elections set voting_starts_at = now() - interval '1 hour' where id=${EID}`);
    await pg.reload();
    await expect(pg.getByText('رأی‌گیری باز است').first()).toBeVisible();
    await expect(pg.getByRole('button', { name: 'نامزد جدید' })).toBeDisabled();
    await expect(pg.locator('tbody tr').first().getByRole('button', { name: 'حذف نامزد' })).toBeDisabled();
    await expect(pg.getByText('مشارکت زنده').first()).toBeVisible();
    await pg.getByRole('button', { name: 'تمدید رأی‌گیری' }).click();
    let dlg = pg.getByRole('dialog');
    await L(dlg, 'تعداد کرسی').fill('2');
    await L(dlg, 'حداکثر انتخاب هر رأی‌دهنده').fill('2');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(dlg.getByText('بعد از شروع رأی‌گیری فقط متن‌ها و تمدید زمان پایان ممکن است')).toBeVisible();
    await L(dlg, 'تعداد کرسی').fill('1');
    await L(dlg, 'حداکثر انتخاب هر رأی‌دهنده').fill('1');
    await dlg.getByLabel('پایان رأی‌گیری — ساعت').fill('11:30');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('تغییرات ذخیره شد');
    await expectSql(
      `select extract(hour from voting_ends_at at time zone 'Asia/Tehran')||':'||extract(minute from voting_ends_at at time zone 'Asia/Tehran') from elections where id=${EID}`,
      '11:30',
    );
    // editing only a text keeps the start time (stored with seconds by the SQL above) as it is
    await pg.getByRole('button', { name: 'تمدید رأی‌گیری' }).click();
    dlg = pg.getByRole('dialog');
    await L(dlg, 'توضیحات و قوانین').fill('قوانین آزمون');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await toast('تغییرات ذخیره شد');
    await pg.getByRole('button', { name: 'پایان زودهنگام رأی‌گیری' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'همین حالا بسته شود' }).click();
    await toast('رأی‌گیری بسته شد');
    await expectSql(`select status, voting_ends_at <= now() from elections where id=${EID}`, 'closed|t');
    const res = pg.locator('section[aria-labelledby="res-t"]');
    await expect(res).toContainText('برای کرسی آخر تساوی هست');
    await res.getByRole('button', { name: 'اعلام نتایج روی سایت' }).click();
    dlg = pg.getByRole('dialog');
    await dlg.getByRole('button', { name: 'اعلام شود' }).click();
    await expect(dlg.getByText('دقیقاً ۱ نفر رو انتخاب کن')).toBeVisible();
    await dlg.getByRole('button', { name: 'انصراف' }).click();
    await res.locator('tbody tr').filter({ hasText: 'نامزد آزمون دو' }).locator('input[type=checkbox]').check();
    await res.getByRole('button', { name: 'اعلام نتایج روی سایت' }).click();
    dlg = pg.getByRole('dialog');
    await expect(dlg.locator('li')).toHaveText(['نامزد آزمون دو']);
    await dlg.getByRole('button', { name: 'اعلام شود' }).click();
    await toast('نتایج اعلام شد');
    await expectSql(`select status, results_published_at is not null from elections where id=${EID}`, 'published|t');
    await expectSql(`select string_agg(full_name_fa, ',') from election_candidates where election_id=${EID} and is_elected`, 'نامزد آزمون دو');
    await expect(pg.getByText('نتایج اعلام‌شده').first()).toBeVisible();
    await expect(pg.getByRole('button', { name: 'تمدید رأی‌گیری' })).toHaveCount(0);
    await expectSql(
      `select count(*) from audit_logs where entity_type='elections' and entity_id=${EID} and action in ('election.create','election.open','election.update','election.close','election.publish')`,
      '6',
    );
  });

  await test.step('elections: delete a draft; dashboard activity label', async () => {
    await pg.goto('/admin/elections');
    await pg.getByRole('button', { name: 'انتخابات جدید' }).click();
    const dlg = pg.getByRole('dialog');
    await L(dlg, 'عنوان').fill(`انتخابات آزمون حذف ${TAG}`);
    await dlg.getByLabel('شروع رأی‌گیری — تاریخ').fill(s1);
    await dlg.getByLabel('شروع رأی‌گیری — ساعت').fill('09:00');
    await dlg.getByLabel('پایان رأی‌گیری — تاریخ').fill(s2);
    await dlg.getByLabel('پایان رأی‌گیری — ساعت').fill('09:00');
    await dlg.getByRole('button', { name: 'ذخیره' }).click();
    await expect(pg).toHaveURL(/\/admin\/elections\/\d+$/);
    await pg.getByRole('button', { name: 'حذف' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف شود' }).click();
    await expect(pg).toHaveURL(/\/admin\/elections$/);
    await toast('انتخابات حذف شد');
    await expectSql(`select count(*) from elections where title_fa='انتخابات آزمون حذف ${TAG}'`, '0');
    await pg.goto('/admin');
    await expect(pg.getByText('نتایج انتخابات رو منتشر کرد').first()).toBeVisible();
  });
  await ctx.close();

  await test.step('mobile: content pages fit', async () => {
    const m = await session(browser, ADMIN, { viewport: { width: 390, height: 844 } });
    const album = await sql('select id from gallery_albums order by id limit 1');
    for (const u of [
      '/admin/posts',
      '/admin/posts/new',
      '/admin/site?tab=banners',
      `/admin/publications/${voltage}`,
      '/admin/gallery',
      `/admin/gallery/${album}`,
      `/admin/elections/${EID}`,
    ]) {
      await m.pg.goto(u);
      await m.pg.waitForLoadState('networkidle');
      expect(await m.pg.evaluate(() => document.documentElement.scrollWidth), u).toBeLessThanOrEqual(390);
    }
    await m.ctx.close();
  });
});

test.afterAll(() => expect(takeErrors().filter((e) => !/status of (400|401|404|409)/.test(e))).toEqual([]));
