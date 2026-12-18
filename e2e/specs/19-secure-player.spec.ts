import { expect, test, type Page } from '@playwright/test';
import { SUPER_ADMIN } from '../support/env';
import { faDigits, session, takeErrors } from '../support/helpers';

/**
 * The course player's protection, on a lesson the buyer of spec 05 owns: the moving watermark (name, masked phone,
 * playback code), full screen taking the frame (so the watermark comes along), one stream at a time (a second
 * device takes over, the first offers to play here again), and the watermark guarding itself.
 */
const SLUG = 'python-for-electrical-engineers';
const BUYER = '09900000006';

/** A paid lesson (free previews aren't limited to one stream). */
async function openLesson(pg: Page) {
  await pg.goto(`/courses/${SLUG}/learn`);
  await pg.getByRole('link', { name: /متغیرها و انواع داده/ }).click();
  await expect(pg.locator('h2', { hasText: 'متغیرها و انواع داده' })).toBeVisible({ timeout: 10_000 });
  await expect(pg.locator('video').first()).toBeVisible({ timeout: 15_000 });
  await pg.waitForFunction(() => (document.querySelector('video')?.readyState ?? 0) >= 2, undefined, { timeout: 15_000 });
}
/**
 * Starts the video. The player may swap the source while it settles (the HLS stream attaching), which aborts a
 * play() in flight ("interrupted by a new load request"): that is retried once the new source is ready.
 */
const play = (pg: Page) =>
  pg.evaluate(async () => {
    for (let i = 0; ; i++) {
      const v = document.querySelector('video')!;
      v.muted = true;
      v.currentTime = 0;
      try {
        return await v.play();
      } catch (e) {
        if ((e as Error).name !== 'AbortError' || i >= 4) throw e;
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  });

test('the watermark shows who is watching, and full screen keeps it', async ({ browser }) => {
  const { ctx, pg } = await session(browser, BUYER);
  await openLesson(pg);
  const mark = pg.locator('[class*="mark"][aria-hidden="true"]');
  await expect(mark).toBeVisible();
  await expect(mark).toContainText('0990•••0006');
  await expect(mark).toContainText(/[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/);
  // no download, picture-in-picture, casting or bare-video full screen in the browser's own controls
  const v = pg.locator('video').first();
  await expect(v).toHaveAttribute('controlslist', /nodownload/);
  await expect(v).toHaveAttribute('controlslist', /nofullscreen/);
  await expect(v).toHaveAttribute('disablepictureinpicture', '');
  // the player's full-screen button takes the frame, watermark included
  await pg.getByRole('button', { name: 'تمام‌صفحه' }).click();
  await pg.waitForFunction(() => !!document.fullscreenElement?.querySelector('[aria-hidden="true"][class*="mark"]'), undefined, { timeout: 5_000 });
  // the bare video asked for full screen (a browser shortcut): moved to the frame
  await pg.evaluate(() => document.exitFullscreen());
  await pg.evaluate(() => document.querySelector('video')!.requestFullscreen());
  await pg.waitForFunction(() => document.fullscreenElement?.tagName === 'DIV', undefined, { timeout: 5_000 });
  await pg.evaluate(() => document.exitFullscreen());
  await ctx.close();
  expect(takeErrors()).toEqual([]);
});

test('one stream at a time: a second device takes over; the first offers to play here again', async ({ browser }) => {
  test.setTimeout(120_000);
  const first = await session(browser, BUYER);
  await openLesson(first.pg);
  await play(first.pg);
  // the same account signs in on another device and plays
  const second = await session(browser, BUYER, { fresh: true });
  await openLesson(second.pg);
  await play(second.pg);
  // the first player learns it at its next heartbeat or request, stops and says why
  const stopped = first.pg.getByRole('alert').filter({ hasText: 'یک پخش هم‌زمان' });
  await expect(stopped).toBeVisible({ timeout: 30_000 });
  expect(await first.pg.evaluate(() => document.querySelector('video')!.paused)).toBe(true);
  // "play here" takes it back; now the second one stops
  await stopped.getByRole('button', { name: 'پخش در این دستگاه' }).click();
  await expect(stopped).toBeHidden();
  await first.pg.waitForFunction(() => (document.querySelector('video')?.readyState ?? 0) >= 2, undefined, { timeout: 15_000 });
  await play(first.pg);
  await play(second.pg).catch(() => undefined);
  await expect(second.pg.getByRole('alert').filter({ hasText: 'یک پخش هم‌زمان' })).toBeVisible({ timeout: 30_000 });
  await first.ctx.close();
  await second.ctx.close();
  takeErrors(); // the replaced player's refused heartbeat (409) and stream
});

test('removing or hiding the watermark stops the video', async ({ browser }) => {
  const { ctx, pg } = await session(browser, BUYER, { fresh: true });
  await openLesson(pg);
  await play(pg);
  await pg.evaluate(() => document.querySelector('[aria-hidden="true"][class*="mark"]')!.remove());
  const alert = pg.getByRole('alert').filter({ hasText: 'نوشتهٔ روی ویدیو' });
  await expect(alert).toBeVisible({ timeout: 5_000 });
  expect(await pg.evaluate(() => document.querySelector('video')!.paused)).toBe(true);
  // reopening brings it back; hiding it with a style rule stops it too
  await alert.getByRole('button', { name: 'پخش در این دستگاه' }).click();
  await expect(pg.locator('[aria-hidden="true"][class*="mark"]')).toBeVisible({ timeout: 10_000 });
  await pg.addStyleTag({ content: '[class*="mark"] { opacity: 0 !important }' });
  await expect(pg.getByRole('alert').filter({ hasText: 'نوشتهٔ روی ویدیو' })).toBeVisible({ timeout: 5_000 });
  await ctx.close();
  takeErrors();
});

test('the admin finds the account behind a watermark code, blocks it, and lifts the block', async ({ browser }) => {
  test.setTimeout(120_000);
  const student = await session(browser, BUYER, { fresh: true });
  await openLesson(student.pg);
  await play(student.pg);
  const code = (await student.pg.locator('[class*="mark"][aria-hidden="true"]').innerText()).match(/[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/)![0];

  const admin = await session(browser, SUPER_ADMIN);
  await admin.pg.goto('/admin/security?tab=playback');
  await admin.pg.getByRole('textbox', { name: 'کد واترمارک' }).fill(code.toLowerCase());
  await admin.pg.getByRole('button', { name: 'پیدا کن' }).click();
  await expect(admin.pg.getByText('متغیرها و انواع داده').first()).toBeVisible();
  await expect(admin.pg.getByText(faDigits(BUYER)).first()).toBeVisible();
  await admin.pg.getByRole('button', { name: 'همهٔ پخش‌های این حساب' }).click();
  const dlg = admin.pg.getByRole('dialog');
  await expect(dlg.getByText(code)).toBeVisible();
  await dlg.getByRole('button', { name: 'بستن دسترسی…' }).click();
  await dlg.getByLabel('دلیل بستن').fill('آزمایش: حساب مشترک');
  await dlg.getByRole('button', { name: 'بستن دسترسی', exact: true }).click();
  await expect(dlg.getByText('دسترسی بسته‌ست: آزمایش: حساب مشترک')).toBeVisible();

  // the student's player stops; a new play is refused with the reason in general terms
  await expect(student.pg.getByRole('alert').filter({ hasText: 'متوقف شده' })).toBeVisible({ timeout: 30_000 });
  await student.pg.reload();
  await student.pg.getByRole('link', { name: /متغیرها و انواع داده/ }).click();
  await expect(student.pg.getByText('استفادهٔ غیرعادی').first()).toBeVisible({ timeout: 10_000 });

  await dlg.getByRole('button', { name: 'باز کردن دسترسی' }).click();
  await expect(dlg.getByText('دسترسی بسته‌ست')).toBeHidden();
  await openLesson(student.pg);
  await student.ctx.close();
  await admin.ctx.close();
  takeErrors(); // the refused heartbeat and play while blocked
});
