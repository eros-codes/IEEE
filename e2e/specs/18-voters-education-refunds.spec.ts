import { expect, test } from '@playwright/test';
import { expectSql, sql, userId } from '../support/db';
import { register } from '../support/fixtures';
import { apiAs, faDigits, L, revalidate, session, takeErrors } from '../support/helpers';
import { SUPER_ADMIN } from '../support/env';

/**
 * What the earlier specs leave out: who may vote (faculty / entry year read from the education fixed at the
 * membership's approval), the member seeing that lock, an admin correcting it; refunding a membership fee; an
 * accepted article placed in an issue and listed on the issue's page.
 */
const VOTER = '09390000181';
const PAYER = '09390000182';
const AUTHOR = '09390000183';
const TAG = Date.now().toString(36);
const SLUG = `voters-${TAG}`;

/** A person who exists from an earlier (failed) run is reused, so the spec can run again. */
async function person(phone: string, first: string) {
  if (await sql('select count(*) from users where phone=$1', [phone]).then((n) => n !== '0')) return;
  await (await register(phone, first, 'آزمون', `u${phone}@example.com`)).dispose();
}

let FAC = '';
let FAC_NAME = '';
let MAJ = '';

test.beforeAll(async () => {
  await person(VOTER, 'رها');
  await person(PAYER, 'بردیا');
  await person(AUTHOR, 'نگار');
  [FAC, MAJ, FAC_NAME] = (await sql('select fm.faculty_id, fm.major_id, f.name_fa from faculty_majors fm join faculties f on f.id = fm.faculty_id order by fm.id limit 1')).split(
    '|',
  );
  // the voter: an approved member, a Tabriz student who entered in 1400; the education was fixed at approval
  const v = await userId(VOTER);
  await sql(`delete from election_voters where user_id = ${v}`);
  await sql(`delete from memberships where user_id = ${v}`);
  await sql(`delete from user_education where user_id = ${v}`);
  await sql(
    `insert into user_education (user_id, student_status, faculty_id, major_id, degree_level, student_id, entry_year, verified_at) values (${v}, 'tabriz', ${FAC}, ${MAJ}, 'bachelor', '400123456', 1400, now())`,
  );
  await sql(`update users set profile_completed_at = now() where id = ${v}`);
  await sql(`insert into memberships (user_id, status, terms_accepted_at, reviewed_at) values (${v}, 'approved', now(), now())`);
});

test.afterAll(() => expect(takeErrors().filter((e) => !/status of (400|403)/.test(e))).toEqual([]));

test('who votes: voter rules, the locked education, an admin correction, then the vote', async ({ browser }) => {
  test.setTimeout(180_000);
  const api = await apiAs(SUPER_ADMIN);
  const day = 86_400_000;
  const e = await api.call('POST', 'admin/elections', {
    slug: SLUG,
    titleFa: `انتخابات ورودی‌ها ${TAG}`,
    seats: 1,
    maxChoices: 1,
    membersOnly: true,
    votingStartsAt: new Date(Date.now() + 2 * day).toISOString(),
    votingEndsAt: new Date(Date.now() + 5 * day).toISOString(),
  });
  for (const fullNameFa of ['نامزد ورودی یک', 'نامزد ورودی دو']) await api.call('POST', `admin/elections/${e.id}/candidates`, { fullNameFa });

  const admin = await session(browser, SUPER_ADMIN);
  await test.step('admin: only one faculty and entry years 1402–1403', async () => {
    await admin.pg.goto(`/admin/elections/${e.id}`);
    const box = admin.pg.locator('section', { has: admin.pg.getByRole('heading', { name: 'چه کسانی رأی می‌دهند' }) });
    await expect(box.getByText('همه').first()).toBeVisible();
    await box.getByRole('button', { name: 'ویرایش شرایط' }).click();
    await box
      .getByRole('group', { name: /فقط این دانشکده‌ها/ })
      .getByText(FAC_NAME, { exact: true })
      .click();
    await box.getByLabel('سال ورود از').fill('1404');
    await box.getByLabel('سال ورود تا').fill('1402');
    await box.getByRole('button', { name: 'ذخیرهٔ شرایط' }).click();
    await expect(box.getByText('سال ورود «از» نباید بعد از «تا» باشد')).toBeVisible();
    await box.getByLabel('سال ورود از').fill('۱۴۰۲');
    await box.getByLabel('سال ورود تا').fill('1403');
    await box.getByRole('button', { name: 'ذخیرهٔ شرایط' }).click();
    await expect(admin.pg.getByText('شرایط رأی‌دهندگان ذخیره شد').first()).toBeVisible();
    await expect(box.getByText(FAC_NAME)).toBeVisible();
    await expect(box.getByText('از ۱۴۰۲ تا ۱۴۰۳')).toBeVisible();
    await expect(box.getByText(/با این شرایط .+ نفر حق رأی دارند/)).toBeVisible();
    await expectSql(`select array_to_string(voter_faculty_ids, ','), voter_entry_year_min, voter_entry_year_max from elections where id = ${e.id}`, `${FAC}|1402|1403`);
  });

  // open it, and start the voting
  await api.call('POST', `admin/elections/${e.id}/open`);
  await sql(`update elections set voting_starts_at = now() - interval '1 hour' where id = ${e.id}`);
  await revalidate('elections');

  const { ctx, pg } = await session(browser, VOTER);
  await test.step('the voter entered in 1400: told why, and the API refuses too', async () => {
    await pg.goto(`/elections/${SLUG}`);
    await expect(pg.getByRole('heading', { name: 'شرایط شرکت در این انتخابات را ندارید' })).toBeVisible();
    await expect(pg.getByText(new RegExp(`دانشکدهٔ ${FAC_NAME}`)).first()).toBeVisible();
    await expect(pg.locator('input[type=checkbox]')).toHaveCount(0);
    const status = await pg.evaluate(async (slug) => {
      const csrf = document.cookie.match(/(?:^|; )(?:__Host-)?csrf_token=([^;]+)/)?.[1] ?? '';
      const r = await fetch(`/api/elections/${slug}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': decodeURIComponent(csrf) },
        body: JSON.stringify({ candidateIds: ['1'] }),
      });
      return r.status;
    }, SLUG);
    expect(status).toBe(403);
  });

  await test.step('the profile shows the education locked; saving a change anyway is refused', async () => {
    await pg.goto('/account/profile');
    await expect(pg.getByTestId('education-locked')).toBeVisible();
    await expect(pg.getByLabel(/^سال ورود/)).toBeDisabled();
    await expect(pg.getByLabel(/^کد دانشجویی/)).toBeDisabled();
    await expect(pg.getByLabel(/^دانشکده/)).toBeDisabled();
    await expect(pg.getByLabel(/^مقطع/)).toBeEnabled(); // the degree is not part of the lock
    const r = await pg.evaluate(
      async (fac) => {
        const csrf = document.cookie.match(/(?:^|; )(?:__Host-)?csrf_token=([^;]+)/)?.[1] ?? '';
        const res = await fetch('/api/me/education', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': decodeURIComponent(csrf) },
          body: JSON.stringify({ studentStatus: 'tabriz', facultyId: fac.f, majorId: fac.m, degreeLevel: 'bachelor', studentId: '400123456', entryYear: 1402 }),
        });
        return (await res.json()).code as string;
      },
      { f: FAC, m: MAJ },
    );
    expect(r).toBe('education_locked');
  });

  await test.step('an admin corrects the entry year from the member panel', async () => {
    const mid = await sql(`select id from memberships where user_id = ${await userId(VOTER)}`);
    await admin.pg.goto(`/admin/members?status=approved&id=${mid}`);
    await admin.pg.getByRole('button', { name: 'اصلاح اطلاعات تحصیلی' }).click();
    const dlg = admin.pg.getByRole('dialog');
    await expect(dlg.getByLabel(/^دانشکده/)).toBeEnabled();
    await dlg.getByLabel(/^سال ورود/).selectOption('1402');
    await dlg.getByRole('button', { name: 'ذخیرهٔ اصلاح' }).click();
    await expect(admin.pg.getByText(/اطلاعات تحصیلی .+ اصلاح شد/).first()).toBeVisible();
    await expect(dlg).toHaveCount(0);
    await expect(admin.pg.getByText(`ورودی ${faDigits(1402)}`)).toBeVisible();
    await expectSql(`select entry_year, verified_at is not null from user_education where user_id = ${await userId(VOTER)}`, '1402|t');
  });

  await test.step('now the voter may vote', async () => {
    await pg.goto(`/elections/${SLUG}`);
    await expect(pg.locator('input[type=checkbox]')).toHaveCount(2);
    await pg.locator('label', { has: pg.getByRole('checkbox', { name: 'نامزد ورودی دو' }) }).click();
    await pg.getByRole('button', { name: 'ثبت رأی' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'ثبت رأی' }).click();
    await expect(pg.getByRole('heading', { name: 'رأی شما ثبت شد' })).toBeVisible();
    await expectSql(`select count(*) from election_voters where election_id = ${e.id}`, '1');
  });
  await ctx.close();
  await admin.ctx.close();
  await api.dispose();
});

test('refunding a membership fee cancels the membership; the member may apply again', async ({ browser }) => {
  const u = await userId(PAYER);
  await sql(`delete from memberships where user_id = ${u}`);
  await sql(`update users set profile_completed_at = now() where id = ${u}`);
  const ref = `MEMREF${TAG}`.toUpperCase();
  const pid = await sql(
    `insert into payments (user_id, amount, purpose, gateway, status, ref_id, paid_at, authority) values (${u}, 2500000, 'membership', 'mock', 'paid', '${ref}', now(), 'AUTH${ref}') returning id`,
  );
  await sql(
    `insert into memberships (user_id, status, terms_accepted_at, reviewed_at, fee, charity_percent, payment_id, paid_at, card_uid, card_issued_at) values (${u}, 'approved', now(), now(), 2500000, 0, ${pid}, now(), 'AB${TAG.toUpperCase()}', now())`,
  );

  const { ctx, pg } = await session(browser, SUPER_ADMIN);
  await pg.goto('/admin/payments');
  await pg.getByLabel('بابت').selectOption('membership');
  await expect(pg).toHaveURL(/purpose=membership/);
  await pg.getByPlaceholder('کد پیگیری یا موبایل').fill(ref);
  const row = pg.locator('tbody tr');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('حق عضویت');
  await row.getByRole('button', { name: 'بازگشت وجه', exact: true }).click();
  const dlg = pg.getByRole('dialog');
  await expect(dlg.getByText('عضویت لغو می‌شه؛ می‌تونه دوباره درخواست بده.')).toBeVisible();
  await L(dlg, 'دلیل').fill('انصراف از عضویت');
  await dlg.getByRole('button', { name: 'ثبت بازگشت وجه' }).click();
  await expect(pg.getByText('بازگشت وجه ثبت شد').first()).toBeVisible();
  await expectSql(`select p.status, m.status, m.card_uid is null from payments p join memberships m on m.payment_id = p.id where p.id = ${pid}`, 'refunded|cancelled|t');
  await ctx.close();

  const member = await session(browser, PAYER);
  await member.pg.goto('/account/membership');
  await expect(member.pg.getByText('عضویت پیشین شما لغو شد')).toBeVisible();
  await expect(member.pg.getByText('حق عضویت بازگردانده شد')).toBeVisible();
  await expect(member.pg.getByRole('button', { name: 'ارسال درخواست' })).toBeVisible();
  await member.ctx.close();
});

test('an accepted article is placed in an issue and listed on its page', async ({ browser }) => {
  const u = await userId(AUTHOR);
  const title = `یادگیری فدرال روی لبه ${TAG}`;
  await sql(
    `insert into article_submissions (user_id, title_fa, authors, abstract_fa, status, file_url, file_name, file_size) values (${u}, '${title}', 'نگار آزمون', 'چکیده‌ای به اندازهٔ کافی بلند برای این مقالهٔ آزمایشی دربارهٔ یادگیری فدرال روی دستگاه‌های لبه.', 'accepted', 'articles/e2e-${TAG}.pdf', 'e2e.pdf', 1024)`,
  );
  const aid = await sql(`select id from article_submissions where title_fa = '${title}'`);
  const issue = await sql(
    "select i.id||'|'||p.slug||'|'||i.slug||'|'||i.issue_number from publication_issues i join publications p on p.id = i.publication_id where p.pub_type = 'magazine' and i.published_at <= now() order by i.issue_number desc limit 1",
  );
  const [iid, pslug, islug, num] = issue.split('|');

  const { ctx, pg } = await session(browser, SUPER_ADMIN);
  await pg.goto(`/admin/articles?status=accepted&id=${aid}`);
  const card = pg.getByRole('complementary', { name: title });
  await card.getByLabel('قرار دادن در شماره').selectOption(iid);
  await expect(pg.getByText('مقاله در شماره قرار گرفت').first()).toBeVisible();
  await expect(card.getByText(`شمارهٔ ${faDigits(num)}`)).toBeVisible();
  await expectSql(`select issue_id from article_submissions where title_fa = '${title}'`, iid);
  await ctx.close();

  const guest = await browser.newContext();
  const g = await guest.newPage();
  await expect
    .poll(
      async () => {
        await g.goto(`/publications/${pslug}/${islug}`);
        return g.getByRole('heading', { name: 'مقاله‌های این شماره' }).count();
      },
      { timeout: 20_000 },
    )
    .toBe(1);
  await expect(g.getByText(title)).toBeVisible();
  await expect(g.getByText('نگار آزمون').first()).toBeVisible();
  await guest.close();
});
