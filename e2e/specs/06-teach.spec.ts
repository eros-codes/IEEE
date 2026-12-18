import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { courseId, expectSql, sql } from '../support/db';
import { BASE, faDigits, guest, media, session, takeErrors } from '../support/helpers';

/** Instructor 09351112255 (speaker «مهندس سارا محمدی»): edits the Python course, sees the ESP32 one read-only. */
const T = '09351112255';
const OTHER = '09351112266';
const speaker = () => sql('select s.id from speakers s join users u on u.id=s.user_id where u.phone=$1', [T]);

test('guards: guests go to login, non-teachers see the denied view', async ({ browser }) => {
  const g = await guest(browser);
  await g.pg.goto('/teach/exam');
  await g.pg.waitForURL(/\/login\?next=%2Fteach%2Fexam/);
  await g.ctx.close();
  const { ctx, pg } = await session(browser, OTHER);
  await pg.goto('/teach');
  await expect(pg.getByText('این بخش مخصوص مدرس‌هاست').first()).toBeVisible();
  await pg.goto('/account');
  await expect(pg.getByRole('link', { name: 'پنل مدرس' })).toHaveCount(0);
  await ctx.close();
});

test('instructor panel: new course end to end, exam, guards on other courses, students, earnings, profile', async ({ browser }) => {
  test.setTimeout(300_000);
  const PY = await courseId('python-for-electrical-engineers');
  const ESP = await courseId('esp32-iot');
  const FPGA = await courseId('digital-circuits-fpga-vhdl');
  const { ctx, pg } = await session(browser, T);
  let cid = '';
  const lessonsOf = (c: string) => `course_lessons l join course_sections s on s.id=l.section_id where s.course_id=${c}`;

  await test.step('account shows the panel link; dashboard', async () => {
    await pg.goto('/account');
    await pg.getByRole('link', { name: 'پنل مدرس' }).click();
    await pg.waitForURL(BASE + '/teach');
    await expect(pg.getByRole('heading', { name: /خوش اومدی/ })).toBeVisible();
    await expect(pg.getByText('برنامه‌نویسی پایتون برای مهندسین برق').first()).toBeVisible();
  });

  await test.step('new course from «دوره‌های من»', async () => {
    await pg.getByRole('navigation').getByRole('link', { name: 'دوره‌های من' }).first().click();
    await pg.waitForURL(BASE + '/teach/courses');
    await pg.getByRole('button', { name: 'دورهٔ جدید' }).click();
    const dlg = pg.getByRole('dialog');
    await dlg.getByLabel(/^اسم دوره/).fill('آزمایش پنل مدرس');
    await dlg.getByLabel('اسم انگلیسی').fill('Teach Panel Test');
    await dlg.getByText('مقدماتی').click();
    await dlg.getByRole('button', { name: 'ساخت دوره' }).click();
    await pg.waitForURL(/\/teach\/courses\/\d+$/);
    cid = pg.url().split('/').pop()!;
    await expect(pg.getByRole('heading', { name: 'آزمایش پنل مدرس', level: 1 })).toBeVisible();
    await expect(pg.getByText('پیش‌نویس').first()).toBeVisible();
    await expectSql(`select level, status from courses where id=${cid}`, 'beginner|draft');
  });

  await test.step('curriculum: two sections, three lessons, move one across, save', async () => {
    await pg.getByRole('button', { name: 'افزودن بخش' }).click();
    await pg.getByRole('button', { name: 'افزودن بخش' }).click();
    await pg.getByLabel('اسم بخش ۱').fill('شروع کار');
    await pg.getByLabel('اسم بخش ۲').fill('پروژه');
    const adds = pg.getByRole('button', { name: 'افزودن درس به این بخش' });
    await adds.nth(0).click();
    await adds.nth(0).click();
    await adds.nth(1).click();
    const names = pg.getByLabel('اسم درس');
    await names.nth(0).fill('معرفی دوره');
    await names.nth(1).fill('نصب ابزارها');
    await names.nth(2).fill('پروژهٔ پایانی');
    // the second lesson down: it is the last of section 1, so it moves into section 2
    await pg.getByRole('button', { name: 'درس پایین‌تر' }).nth(1).click();
    await expect(pg.getByText('تغییرهای سرفصل ذخیره نشده').first()).toBeVisible();
    await pg.getByRole('button', { name: 'ذخیرهٔ سرفصل‌ها' }).click();
    await expect(pg.getByText('سرفصل‌ها ذخیره شد').first()).toBeVisible();
    expect((await sql(`select s.title_fa, l.title_fa, l.sort_order from ${lessonsOf(cid)} order by s.sort_order, l.sort_order`)).split('\n')).toEqual([
      'شروع کار|معرفی دوره|0',
      'پروژه|نصب ابزارها|0',
      'پروژه|پروژهٔ پایانی|1',
    ]);
    await expect(pg.getByText('تغییرهای سرفصل ذخیره نشده')).toHaveCount(0);
    await expect(pg.getByRole('button', { name: 'ارسال برای بررسی ادمین' }), 'no ready video yet').toBeDisabled();
  });

  await test.step('video upload, preview, wrong type refused, attachment add/remove, lesson delete', async () => {
    await pg.getByRole('button', { name: 'جزئیات و ویدیوی معرفی دوره' }).click();
    await pg.getByText('پیش‌نمایش رایگان (همه').click();
    await pg.getByRole('button', { name: 'ذخیرهٔ سرفصل‌ها' }).click();
    await expect(pg.getByText('سرفصل‌ها ذخیره شد').first()).toBeVisible();
    let chooser = pg.waitForEvent('filechooser');
    await pg.getByRole('button', { name: 'آپلود ویدیو' }).click();
    await (await chooser).setFiles(media('lesson.mp4'));
    await expect(pg.getByText('ویدیوی «معرفی دوره» آپلود شد').first()).toBeVisible({ timeout: 30_000 });
    // with VOD_DRIVER=hls the video is ready once ffmpeg has converted it (the panel refreshes while it works)
    await expect(pg.getByRole('button', { name: 'دیدن ویدیو' })).toBeVisible({ timeout: 90_000 });
    await expectSql(`select l.video_status, l.duration_seconds > 0, l.is_free_preview from ${lessonsOf(cid)} and l.title_fa='معرفی دوره'`, 'ready|t|t');
    await pg.getByRole('button', { name: 'دیدن ویدیو' }).click();
    const dlg = pg.getByRole('dialog');
    await expect(dlg.locator('video')).toBeVisible({ timeout: 15_000 });
    await pg.waitForFunction(() => ((document.querySelector('dialog video') as HTMLVideoElement | null)?.readyState ?? 0) >= 1, undefined, { timeout: 15_000 });
    await dlg.getByRole('button', { name: 'بستن' }).click();

    chooser = pg.waitForEvent('filechooser');
    await pg.getByRole('button', { name: 'جایگزینی ویدیو' }).click();
    await (await chooser).setFiles(media('card.pdf'));
    await expect(pg.getByText('فقط فایل MP4 یا MOV').first()).toBeVisible();

    chooser = pg.waitForEvent('filechooser');
    await pg.getByRole('button', { name: 'افزودن پیوست' }).click();
    await (await chooser).setFiles(media('card.pdf'));
    const link = pg.getByRole('link', { name: 'card' });
    await expect(link).toBeVisible({ timeout: 15_000 });
    const href = (await link.getAttribute('href'))!;
    expect(href).toMatch(/^\/api\/me\/attachments\/\d+$/); // private: only through the signed-in API
    expect(await pg.evaluate(async (u) => (await fetch(u)).status, href)).toBe(200);
    pg.once('dialog', (d) => d.accept());
    await pg.getByRole('button', { name: 'حذف پیوست card' }).click();
    await expect(link).toHaveCount(0);
    await expectSql(`select count(*) from lesson_attachments where lesson_id in (select l.id from ${lessonsOf(cid)})`, '0');

    await pg.getByRole('button', { name: 'حذف درس پروژهٔ پایانی' }).click();
    await pg.getByRole('button', { name: 'ذخیرهٔ سرفصل‌ها' }).click();
    await expect(pg.getByText('سرفصل‌ها ذخیره شد').first()).toBeVisible();
    await expectSql(`select count(*) from ${lessonsOf(cid)}`, '2');
  });

  await test.step('course info, cover, description with a list; submit for review', async () => {
    await pg.getByLabel('خلاصه').fill('یه دورهٔ آزمایشی برای پنل مدرس.');
    await pg.getByLabel('توی این دوره یاد می‌گیری').fill('ساخت دوره\nآپلود ویدیو');
    await pg.getByLabel('توضیحات کامل').fill('پاراگراف اول.\n\n- مورد یک\n- مورد دو');
    const chooser = pg.waitForEvent('filechooser');
    await pg.getByRole('button', { name: 'آپلود کاور' }).click();
    await (await chooser).setFiles(media('cover.jpg'));
    await expect(pg.getByRole('img', { name: 'کاور دوره' })).toBeVisible({ timeout: 15_000 });
    await pg.getByRole('button', { name: 'ذخیرهٔ اطلاعات دوره' }).click();
    await expect(pg.getByText('اطلاعات دوره ذخیره شد').first()).toBeVisible();
    const row = await sql(`select summary_fa, outcomes_fa, description_fa, cover_url is not null, price from courses where id=${cid}`);
    expect(row.startsWith('یه دورهٔ آزمایشی')).toBe(true);
    expect(row).toContain('<ul><li>مورد یک</li><li>مورد دو</li></ul>');
    expect(row.endsWith('|t|0')).toBe(true);
    await pg.reload();
    await expect(pg.getByLabel('توضیحات کامل')).toHaveValue('پاراگراف اول.\n\n- مورد یک\n- مورد دو');

    await pg.getByRole('button', { name: 'ارسال برای بررسی ادمین' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'ارسال' }).click();
    await expect(pg.getByText('برای بررسی ادمین فرستاده شد').first()).toBeVisible();
    await expect(pg.getByText('در انتظار بررسی').first()).toBeVisible();
    await expectSql(`select status from courses where id=${cid}`, 'in_review');
  });

  await test.step('exam: validation, create, add / edit / delete a question, settings', async () => {
    const examQ = `exam_questions q join exams e on e.id=q.exam_id where e.course_id=${cid}`;
    await pg.getByRole('link', { name: 'ساخت آزمون' }).click();
    await pg.waitForURL(new RegExp(`/teach/exam\\?course=${cid}`));
    await expect(pg.getByText('این دوره هنوز آزمون نداره').first()).toBeVisible();
    await pg.getByLabel('نمرهٔ قبولی (٪)').fill('150');
    await pg.getByRole('button', { name: 'ساخت آزمون' }).click();
    await expect(pg.getByText('عددی بین ۱ تا ۱۰۰').first()).toBeVisible();
    await pg.getByLabel('نمرهٔ قبولی (٪)').fill('۶۰'); // Persian digits are accepted
    await pg.getByRole('button', { name: 'ساخت آزمون' }).click();
    await expect(pg.getByText('آزمون ساخته شد').first()).toBeVisible();
    await expectSql(`select passing_score, max_attempts from exams where course_id=${cid}`, '60|3');
    await expect(pg.getByRole('heading', { name: 'سؤال جدید' })).toBeVisible();
    await pg.getByLabel(/^متن سؤال/).fill('خروجی ۲ + ۲ چیه؟');
    for (const [i, v] of ['۳', '۴', '۵', '۲۲'].entries()) await pg.getByLabel(`متن گزینهٔ ${'۱۲۳۴'[i]}`).fill(v);
    await pg.getByLabel('گزینهٔ ۲ درسته').check();
    await pg.getByRole('button', { name: 'افزودن سؤال' }).click();
    await expect(pg.getByText('سؤال اضافه شد').first()).toBeVisible();
    await expect(pg.getByRole('heading', { name: 'ویرایش سؤال ۱' })).toBeVisible();
    await expectSql(`select body_fa from exam_options where is_correct and question_id in (select q.id from ${examQ})`, '۴');
    await pg.getByRole('button', { name: 'حذف گزینهٔ ۴' }).click();
    await pg.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await expect(pg.getByText('سؤال ذخیره شد').first()).toBeVisible();
    await expectSql(`select count(*) from exam_options where question_id in (select q.id from ${examQ})`, '3');
    await pg.getByRole('button', { name: 'سؤال جدید' }).click();
    await expect(pg.getByRole('heading', { name: 'سؤال جدید' })).toBeVisible();
    await pg.getByRole('button', { name: /^۱\. خروجی/ }).click();
    await pg.getByRole('button', { name: 'حذف سؤال' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'حذف' }).click();
    await expect(pg.getByText('سؤال حذف شد').first()).toBeVisible();
    await expectSql(`select count(*) from ${examQ}`, '0');
    await pg.getByRole('button', { name: 'تنظیمات آزمون' }).click();
    const dlg = pg.getByRole('dialog');
    await dlg.getByText('آزمون فعاله').click();
    await dlg.getByRole('button', { name: 'ذخیرهٔ تنظیمات' }).click();
    await expect(pg.getByText('آزمون غیرفعاله').first()).toBeVisible();
    await expectSql(`select is_active, passing_score from exams where course_id=${cid}`, 'f|60');
    // an existing exam lists its questions
    await pg.getByLabel('دوره', { exact: true }).selectOption(PY);
    await pg.waitForURL(new RegExp(`course=${PY}`));
    await expect(pg.getByRole('heading', { name: /ویرایش سؤال/ })).toBeVisible();
  });

  await test.step('read-only course, a course I do not teach, preview without enrolling', async () => {
    await pg.goto(`/teach/courses/${ESP}`);
    await expect(pg.getByText('اجازهٔ ویرایش محتوا رو نداری').first()).toBeVisible();
    await expect(pg.getByRole('button', { name: 'افزودن بخش' })).toHaveCount(0);
    await expect(pg.getByRole('button', { name: 'ذخیرهٔ اطلاعات دوره' })).toHaveCount(0);
    await pg.goto(`/teach/courses/${FPGA}`);
    await expect(pg.getByText('به این دوره دسترسی نداری.').first()).toBeVisible();
    await pg.goto(`/teach/courses/${PY}`);
    await pg
      .getByRole('button', { name: /^جزئیات و ویدیوی/ })
      .first()
      .click();
    await pg.getByRole('button', { name: 'دیدن ویدیو' }).click();
    await expect(pg.getByRole('dialog').locator('video')).toBeVisible({ timeout: 15_000 });
    await pg.getByRole('dialog').getByRole('button', { name: 'بستن' }).click();
  });

  await test.step('students: table, funnel, search, CSV without phone numbers', async () => {
    await pg.goto(`/teach/students?course=${PY}`);
    await expect(pg.getByRole('heading', { name: /قیف یادگیری/ })).toBeVisible();
    const n = Number(await sql(`select count(*) from enrollments where course_id=${PY} and status='active'`));
    await expect(pg.locator('tbody tr')).toHaveCount(Math.min(n, 20));
    await expect(pg.getByText(/^[۰-۹]+ دانشجو$/)).toBeVisible();
    await pg.getByLabel('جستجوی نام دانشجو').fill('ناموجودزززز');
    await expect(pg.getByText('دانشجویی با «ناموجودزززز» پیدا نشد.').first()).toBeVisible();
    expect(pg.url()).toContain('q=');
    await pg.getByLabel('جستجوی نام دانشجو').fill('');
    await expect(pg.locator('tbody tr')).toHaveCount(Math.min(n, 20));
    const download = pg.waitForEvent('download');
    await pg.getByRole('button', { name: 'خروجی Excel' }).click();
    const csv = readFileSync(await (await download).path(), 'utf8')
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter(Boolean);
    expect(csv[0].startsWith('نام,ثبت‌نام')).toBe(true);
    expect(csv).toHaveLength(n + 1);
    expect(csv.join('')).not.toMatch(/09\d{9}/);
    await pg.goto(`/teach/students?course=${ESP}`);
    await expect(pg.getByLabel('دوره', { exact: true })).toHaveValue(ESP);
  });

  await test.step('earnings: totals, chart, reversed sale, payout, share; payout account', async () => {
    await pg.goto('/teach/earnings');
    await expect(pg.getByText('کل درآمد (تومان)').first()).toBeVisible();
    // pending + available + paid (6 × 356,000 toman from the fixture, plus any course sold by earlier specs)
    const total =
      Number(await sql(`select coalesce(sum(amount), 0) from instructor_earnings where speaker_id=${await speaker()} and status in ('pending','available','paid')`)) / 10;
    await expect(pg.getByText(`${faDigits(Math.round(total / 1e5) / 10).replace('.', '٫')} میلیون`).first()).toBeVisible();
    await expect(pg.locator('section[aria-labelledby="chart-t"] li')).toHaveCount(6);
    await expect(pg.getByText('بازگشت وجه').first()).toBeVisible();
    await expect(pg.getByText('1405070198765').first()).toBeVisible();
    await expect(pg.locator('section[aria-labelledby="share-t"]').getByText('۲۵٪')).toBeVisible();
    await expect(pg.getByText('هنوز حسابی ثبت نکردی').first()).toBeVisible();
    await pg.getByRole('button', { name: 'ثبت حساب' }).click();
    await pg.getByLabel(/^شمارهٔ شبا/).fill('IR062960000000100324200002');
    await pg.getByLabel(/^نام صاحب حساب/).fill('سارا محمدی');
    await pg.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await expect(pg.getByText('این شمارهٔ شبا معتبر نیست').first()).toBeVisible();
    await pg.getByLabel(/^شمارهٔ شبا/).fill('۰۶۲۹۶۰۰۰۰۰۰۰۱۰۰۳۲۴۲۰۰۰۰۱');
    await pg.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await expect(pg.getByText('IR** **** **** **** **** 0001').first()).toBeVisible();
    await expectSql(
      `select payout_iban_encrypted is not null and payout_iban_encrypted not like '%0629%', payout_holder_name from speakers where id=${await speaker()}`,
      't|سارا محمدی',
    );
  });

  await test.step('profile: validation, preview card, photo, save; the public course page follows', async () => {
    await pg.goto('/teach/profile');
    await expect(pg.getByText('IR** **** **** **** **** 0001').first()).toBeVisible();
    await pg.getByRole('textbox', { name: 'لینکدین' }).fill('https://example.com/x');
    await pg.getByRole('button', { name: 'ذخیرهٔ پروفایل' }).click();
    await expect(pg.getByText('با https://linkedin.com/ شروع بشه').first()).toBeVisible();
    await pg.getByRole('textbox', { name: 'لینکدین' }).fill('https://www.linkedin.com/in/sara');
    await pg.getByLabel('عنوان').fill('توسعه‌دهندهٔ نرم‌افزار در صنعت برق');
    await expect(pg.getByLabel('پیش‌نمایش کارت مدرس').getByText('توسعه‌دهندهٔ نرم‌افزار در صنعت برق')).toBeVisible();
    const chooser = pg.waitForEvent('filechooser');
    await pg.getByRole('button', { name: /(آپلود|تغییر) عکس/ }).click();
    await (await chooser).setFiles(media('cover.jpg'));
    await expect(pg.getByRole('img', { name: 'عکس پروفایل' })).toBeVisible({ timeout: 15_000 });
    await pg.getByRole('button', { name: 'ذخیرهٔ پروفایل' }).click();
    await expect(pg.getByText('پروفایل ذخیره شد').first()).toBeVisible();
    await expectSql(
      `select headline_fa, linkedin_url, photo_url like '%/images/%' from speakers where id=${await speaker()}`,
      'توسعه‌دهندهٔ نرم‌افزار در صنعت برق|https://www.linkedin.com/in/sara|t',
    );
    await expect(async () => {
      await pg.goto('/courses/python-for-electrical-engineers');
      await expect(pg.getByText('توسعه‌دهندهٔ نرم‌افزار در صنعت برق').first()).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
  });
  await ctx.close();

  await test.step('mobile: every panel page fits a phone screen', async () => {
    const m = await session(browser, T, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const u of [`/teach/courses/${cid}`, `/teach/students?course=${PY}`, `/teach/exam?course=${PY}`, '/teach/earnings', '/teach/profile', '/teach']) {
      await m.pg.goto(u);
      await m.pg.waitForLoadState('networkidle');
      expect(await m.pg.evaluate(() => document.documentElement.scrollWidth), u).toBeLessThanOrEqual(391);
    }
    await m.ctx.close();
  });
});

test.afterAll(() => expect(takeErrors().filter((e) => !/favicon|401|status of 40[034]/.test(e))).toEqual([]));
