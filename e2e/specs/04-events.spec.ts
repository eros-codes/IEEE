import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { BASE, guest, media, session, takeErrors } from '../support/helpers';

const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

test('free class: register, ticket with QR, calendar file, cancel', async ({ browser }) => {
  const { ctx, pg } = await session(browser, '09900000003');
  await pg.goto('/events/kicad-pcb-workshop');
  const btn = pg.getByRole('button', { name: 'ثبت‌نام در کلاس' });
  await expect(btn).toBeEnabled();
  await btn.click();
  const dlg = pg.getByRole('dialog');
  await expect(dlg.getByText('رایگان').first()).toBeVisible();
  await dlg.getByRole('button', { name: 'ثبت‌نام قطعی' }).click();
  await expect(dlg.getByRole('heading', { name: 'ثبت‌نام شما قطعی شد' })).toBeVisible();
  await dlg.getByRole('button', { name: 'بستن' }).last().click();
  await expect(pg.getByText('ثبت‌نام شما قطعی است').first()).toBeVisible();
  await expect(pg.getByRole('link', { name: 'مشاهدهٔ بلیت' })).toBeVisible();

  await pg.goto('/account/events');
  const t = pg.locator('article', { hasText: 'کارگاه طراحی PCB' });
  await expect(t).toBeVisible();
  await expect(t.locator('svg path').first()).toBeAttached(); // the QR code
  const download = pg.waitForEvent('download');
  await t.getByRole('button', { name: 'افزودن به تقویم' }).click();
  const ics = readFileSync(await (await download).path(), 'utf8');
  expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true);
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(6); // one per session
  expect(
    ics.split('\r\n').filter((l) => Buffer.byteLength(l) > 75),
    'lines folded at 75 octets',
  ).toEqual([]);

  await t.getByRole('button', { name: 'لغو ثبت‌نام' }).click();
  await pg.getByRole('dialog').getByRole('button', { name: 'لغو ثبت‌نام' }).click();
  await expect(pg.getByText('ثبت‌نام شما لغو شد').first()).toBeVisible();
  await expect(pg.locator('article', { hasText: 'کارگاه طراحی PCB' })).toHaveCount(0);
  await ctx.close();
});

test('paid conference: wrong and good discount code, bank success, result page, ticket', async ({ browser }) => {
  const { ctx, pg } = await session(browser, '09900000004');
  await pg.goto('/events/ai-in-power-systems-1405');
  const btn = pg.getByRole('button', { name: 'ثبت‌نام در همایش' });
  await expect(btn).toBeEnabled();
  await btn.click();
  const dlg = pg.getByRole('dialog');
  await expect(dlg.getByText('مبلغ نهایی')).toBeVisible();
  await dlg.getByPlaceholder('کد تخفیف').fill('NOPE');
  await dlg.getByRole('button', { name: 'اعمال' }).click();
  await expect(dlg.getByRole('alert')).toBeVisible();
  await dlg.getByPlaceholder('کد تخفیف').fill('test20'); // codes are case-insensitive
  await dlg.getByRole('button', { name: 'اعمال' }).click();
  await expect(dlg.getByText('۱۲۰,۰۰۰ تومان')).toBeVisible();
  await dlg.getByRole('button', { name: 'ادامه و پرداخت' }).click();
  await pg.waitForURL(/\/payments\/mock\//);
  await pg.getByRole('link', { name: 'پرداخت موفق' }).click();
  await pg.waitForURL(/\/payments\/result\?payment=success/, { timeout: 15_000 });
  await expect(pg.getByRole('heading', { name: 'پرداخت موفق بود' })).toBeVisible();
  await expect(pg.getByText('کد پیگیری').first()).toBeVisible();
  await expect(pg.getByText('۱۲۰,۰۰۰ تومان').first()).toBeVisible();
  await pg.getByRole('link', { name: 'بازگشت به رویداد' }).click();
  await pg.waitForURL(/\/events\/ai-in-power-systems-1405$/);
  await expect(pg.getByText('ثبت‌نام شما قطعی است').first()).toBeVisible();
  await ctx.close();
});

test('paid visit: bank cancel, failed result, pending ticket, cancel it', async ({ browser }) => {
  const { ctx, pg } = await session(browser, '09900000005');
  await pg.goto('/events/sofian-power-plant-visit');
  await pg.getByRole('button', { name: 'ثبت‌نام در بازدید' }).click();
  const dlg = pg.getByRole('dialog');
  await expect(dlg.getByText('مبلغ نهایی')).toBeVisible();
  await dlg.getByRole('button', { name: 'ادامه و پرداخت' }).click();
  await pg.waitForURL(/\/payments\/mock\//);
  await pg.getByRole('link', { name: 'انصراف' }).click();
  await pg.waitForURL(/\/payments\/result\?payment=failed/, { timeout: 15_000 });
  await expect(pg.getByRole('heading', { name: 'پرداخت انجام نشد' })).toBeVisible();
  await expect(pg.getByRole('link', { name: 'تلاش دوباره' })).toBeVisible();
  await pg.goto('/events/sofian-power-plant-visit');
  await expect(pg.getByRole('button', { name: /^پرداخت/ })).toBeVisible();
  await pg.goto('/account/events');
  const t = pg.locator('article', { hasText: 'نیروگاه' });
  await expect(t.getByText('منتظر پرداخت')).toBeVisible();
  await t.getByRole('button', { name: 'لغو ثبت‌نام' }).click();
  await pg.getByRole('dialog').getByRole('button', { name: 'لغو ثبت‌نام' }).click();
  await expect(pg.locator('article', { hasText: 'نیروگاه' })).toHaveCount(0);
  await ctx.close();
});

test('team competition: validation, every question type, create a team, join it with the code on mobile', async ({ browser }) => {
  let code = '';
  {
    const { ctx, pg } = await session(browser, '09900000006');
    await pg.goto('/events/team-test');
    await pg.getByRole('button', { name: 'ثبت‌نام در مسابقه' }).click();
    const dlg = pg.getByRole('dialog');
    await expect(dlg.getByText('مبلغ نهایی')).toBeVisible();
    await dlg.getByRole('button', { name: 'ادامه و پرداخت' }).click(); // empty → errors, no request
    await expect(dlg.getByText('نام تیم باید دست‌کم ۲ حرف باشد')).toBeVisible();
    await expect(dlg.getByText('تأیید این مورد الزامی است')).toBeVisible();
    await dlg.getByLabel(/^نام تیم/).fill('Test Bots');
    await dlg.getByLabel(/^سطح آشنایی/).selectOption('متوسط');
    await dlg.getByLabel(/^بردی که/).selectOption('ESP32');
    await dlg.getByLabel(/^لینک ویدیو/).fill('https://example.com/v');
    await dlg.getByLabel(/^توضیح کوتاه/).fill('ربات چهارچرخ با لیدار');
    await dlg.getByRole('checkbox', { name: 'بینایی ماشین' }).click();
    await dlg.getByRole('checkbox', { name: /قوانین مسابقه/ }).click();
    const chooser = pg.waitForEvent('filechooser');
    await dlg.getByRole('button', { name: 'انتخاب فایل' }).click();
    await (await chooser).setFiles(media('card.pdf'));
    await expect(dlg.getByText('card.pdf')).toBeVisible();
    await dlg.getByRole('button', { name: 'ادامه و پرداخت' }).click();
    await pg.waitForURL(/\/payments\/mock\//);
    await pg.getByRole('link', { name: 'پرداخت موفق' }).click();
    await pg.waitForURL(/\/payments\/result/, { timeout: 15_000 });
    await expect(pg.getByText(/ثبت‌نام تیم/)).toBeVisible();
    await pg.goto('/events/team-test');
    const copy = pg.getByRole('button', { name: /کپی کد دعوت/ });
    await expect(copy).toBeVisible();
    code = /کپی کد دعوت (\S+)/.exec((await copy.getAttribute('aria-label'))!)![1];
    await ctx.close();
  }
  const { ctx, pg } = await session(browser, '09900000007', mobile);
  await pg.goto('/events/team-test');
  await pg.mouse.wheel(0, 1600);
  await pg.getByRole('button', { name: 'ثبت‌نام در مسابقه' }).first().click();
  const dlg = pg.getByRole('dialog');
  await dlg.getByRole('radio', { name: 'پیوستن با کد دعوت' }).click();
  await dlg.getByLabel(/^کد دعوت تیم/).fill('WRONG1');
  await dlg.getByLabel(/^سطح آشنایی/).selectOption('مبتدی');
  await dlg.getByLabel(/^بردی که/).selectOption('Arduino');
  await dlg.getByRole('checkbox', { name: /قوانین مسابقه/ }).click();
  await dlg.getByRole('button', { name: 'ادامه و پرداخت' }).click();
  await expect(dlg.getByText('کد تیم معتبر نیست')).toBeVisible();
  await dlg.getByLabel(/^کد دعوت تیم/).fill(code.toLowerCase());
  await dlg.getByRole('button', { name: 'ادامه و پرداخت' }).click();
  await pg.waitForURL(/\/payments\/mock\//);
  await pg.getByRole('link', { name: 'پرداخت موفق' }).click();
  await pg.waitForURL(/\/payments\/result/, { timeout: 15_000 });
  await pg.goto('/account/events');
  const t = pg.locator('article', { hasText: 'مسابقهٔ آزمایشی تیمی' });
  await expect(t.getByText('Test Bots')).toBeVisible();
  await expect(t.getByText('(سرگروه)')).toBeVisible();
  await ctx.close();
});

test('guest: login link keeps the way back; past events have no button; tabs follow the hash', async ({ browser }) => {
  const { ctx, pg } = await guest(browser);
  await pg.goto('/events/kicad-pcb-workshop');
  await expect(pg.getByRole('link', { name: 'ثبت‌نام در کلاس' })).toHaveAttribute('href', '/login?next=%2Fevents%2Fkicad-pcb-workshop');
  await pg.goto('/events/ieee-day-2026');
  await expect(pg.getByText('برگزار شد').first()).toBeVisible();
  await expect(pg.getByRole('button', { name: /^ثبت‌نام/ })).toHaveCount(0);
  await pg.goto('/events/robotabriz-1405#teams');
  await expect(pg.getByRole('tab', { name: /تیم‌ها/ })).toHaveAttribute('aria-selected', 'true');
  await pg.getByRole('tab', { name: 'معرفی و قوانین' }).click();
  expect(await pg.evaluate(() => location.hash)).toBe('#about');
  await ctx.close();
  expect(BASE).toBeTruthy();
});

test.afterAll(() => expect(takeErrors()).toEqual([]));
