import { createHmac } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { request, type APIRequestContext, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from '@playwright/test';
import { API, API_LOG, BASE, REVALIDATE_SECRET, RUN } from './env';

export { BASE, API };

const readLog = () => (existsSync(API_LOG) ? readFileSync(API_LOG, 'utf8') : '');

/** Where the API log ends now; codes sent after this point are the new ones. */
export const logPos = () => readLog().length;
/** What the API logged since `pos` (SMS and e-mail texts with the console drivers). */
export const apiLogSince = (pos: number) => readLog().slice(pos);

/** Waits for a line written to the API log after `after` and returns the first group of `pattern`. */
export async function fromLog(pattern: RegExp, after: number, what = String(pattern)): Promise<string> {
  const g = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
  for (let i = 0; i < 80; i++) {
    const text = readLog().slice(after);
    const all = [...text.matchAll(g)];
    if (all.length) return all[all.length - 1][1];
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`nothing in the API log for ${what}`);
}

/** The SMS code the console driver logged for this phone (sent after `after`). */
export const otpFor = (phone: string, after: number) => fromLog(new RegExp(`OTP for ${phone}: (\\d{5})`), after, `OTP for ${phone}`);

/** A label matched exactly, ignoring the trailing «*» of required fields. */
export const L = (page: Page | ReturnType<Page['locator']>, name: string) => page.getByLabel(new RegExp('^' + esc(name) + '\\s*\\*?$'));
export const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Console errors and uncaught exceptions of every page passed to watch(); each spec asserts it stays empty. */
export const errors: string[] = [];
export function watch(page: Page) {
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // expected 4xx answers (a wrong code, a forbidden page) are part of the scenarios
    if (/status of 4\d\d/.test(t)) return;
    // demo content links to example.com files: unreachable without internet, not the site's fault
    const from = m.location().url;
    if (/^Failed to load resource: net::ERR_/.test(t) && from && !/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(from)) return;
    errors.push(t.slice(0, 300));
  });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 300)));
  return page;
}
export function takeErrors() {
  return errors.splice(0, errors.length);
}

/** Signs in through the API from the page, so the cookies land in the browser context. */
export async function login(page: Page, phone: string) {
  if (!page.url().startsWith(BASE)) await page.goto(BASE + '/login');
  const pos = logPos();
  const ask = () =>
    page.evaluate(
      async (phone) => (await fetch('/api/auth/otp/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }) })).status,
      phone,
    );
  let status = await ask();
  // a code was just sent to this phone (e.g. by register() a moment ago): wait out the resend interval once
  if (status === 429) {
    await page.waitForTimeout(1_500);
    status = await ask();
  }
  if (status !== 200) throw new Error(`otp request for ${phone}: ${status}`);
  const code = await otpFor(phone, pos);
  const [s, body] = await page.evaluate(
    async ([phone, code]) => {
      const r = await fetch('/api/auth/otp/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, code }) });
      return [r.status, await r.text()] as const;
    },
    [phone, code] as const,
  );
  if (s !== 200 || !body.includes('"user"')) throw new Error(`verify for ${phone}: ${s} ${body.slice(0, 200)}`);
}

/**
 * A browser context signed in as `phone`. The cookies are kept for the rest of the run (e2e/.run/state-<phone>.json),
 * so each person signs in with an SMS code once.
 */
export async function session(browser: Browser, phone: string, opts: BrowserContextOptions & { fresh?: boolean } = {}): Promise<{ ctx: BrowserContext; pg: Page }> {
  const path = join(RUN, `state-${phone}.json`);
  const { fresh, ...rest } = opts;
  if (fresh) rmSync(path, { force: true }); // a new sign-in, e.g. after a role change
  opts = rest;
  const ctx = await browser.newContext({ locale: 'fa-IR', acceptDownloads: true, storageState: existsSync(path) ? path : undefined, ...opts });
  const pg = watch(await ctx.newPage());
  await pg.goto(BASE + '/login');
  const ok =
    (await pg.evaluate(async () => (await fetch('/api/auth/me')).status)) === 200 ||
    (await pg.evaluate(async () => (await fetch('/api/auth/refresh', { method: 'POST' })).status)) === 200;
  if (!ok) {
    await ctx.clearCookies();
    await login(pg, phone);
  }
  await ctx.storageState({ path });
  return { ctx, pg };
}

/** A guest browser context (Persian, desktop size unless opts say otherwise). */
export async function guest(browser: Browser, opts: BrowserContextOptions = {}) {
  const ctx = await browser.newContext({ locale: 'fa-IR', acceptDownloads: true, ...opts });
  return { ctx, pg: watch(await ctx.newPage()) };
}

export interface Api {
  call<T = any>(method: string, path: string, body?: unknown, opts?: { multipart?: Record<string, any>; ok?: boolean }): Promise<T>;
  raw(method: string, path: string, body?: unknown, opts?: { multipart?: Record<string, any> }): Promise<{ status: number; json: any; text: string }>;
  ctx: APIRequestContext;
  dispose(): Promise<void>;
}

/** The API, signed in as `phone` through an SMS code, with the CSRF token on every request. */
export async function apiAs(phone: string): Promise<Api> {
  const ctx = await request.newContext({ baseURL: API + '/', extraHTTPHeaders: { Origin: BASE } });
  let pos = logPos();
  let r = await ctx.post('auth/otp/request', { data: { phone } });
  // the same phone signed in a moment ago (the previous spec): wait out the resend cooldown, like a person would
  for (let i = 0; i < 3 && r.status() === 429; i++) {
    const wait = Number((await r.json().catch(() => null))?.details?.retryAfter ?? 0);
    if (!wait || wait > 90) break;
    await new Promise((ok) => setTimeout(ok, wait * 1000 + 200));
    pos = logPos();
    r = await ctx.post('auth/otp/request', { data: { phone } });
  }
  if (!r.ok()) throw new Error(`otp request ${phone}: ${r.status()} ${await r.text()}`);
  const v = await ctx.post('auth/otp/verify', { data: { phone, code: await otpFor(phone, pos) } });
  if (!v.ok()) throw new Error(`verify ${phone}: ${v.status()} ${await v.text()}`);
  const csrf = (await v.json()).csrfToken as string;
  const raw: Api['raw'] = async (method, path, body, opts = {}) => {
    const res = await ctx.fetch(path.replace(/^\//, ''), {
      method,
      headers: { 'X-CSRF-Token': csrf },
      ...(opts.multipart ? { multipart: opts.multipart } : body !== undefined ? { data: body } : {}),
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* not JSON */
    }
    return { status: res.status(), json, text };
  };
  return {
    ctx,
    raw,
    async call(method, path, body, opts = {}) {
      const res = await raw(method, path, body, opts);
      if (res.status >= 400 && opts.ok !== false) throw new Error(`${method} ${path}: ${res.status} ${res.text.slice(0, 400)}`);
      return res.json;
    },
    dispose: () => ctx.dispose(),
  };
}

/** Tells the site to rebuild cached pages with these tags (what the API does after an admin change). */
export async function revalidate(...tags: string[]) {
  const body = JSON.stringify({ tags });
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac('sha256', REVALIDATE_SECRET).update(`${t}.${body}`).digest('hex');
  const r = await fetch(BASE + '/api/revalidate', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ieee-signature': `t=${t},v1=${sig}` }, body });
  if (!r.ok) throw new Error(`revalidate ${tags}: ${r.status}`);
}

/** A file under e2e/fixtures/media. */
export const media = (name: string) => join(__dirname, '..', 'fixtures', 'media', name);

/** Valid Iranian national code from a 9-digit prefix (the last digit is the checksum). */
export function nationalCode(prefix: string) {
  const s = [...prefix].reduce((a, d, i) => a + Number(d) * (10 - i), 0) % 11;
  return prefix + String(s < 2 ? s : 11 - s);
}

export const rand = (n: number) => String(Math.floor(Math.random() * 10 ** n)).padStart(n, '0');

/** A small CSV reader (quotes, commas and newlines inside quotes, BOM). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  const t = text.replace(/^\uFEFF/, ''); // Excel's BOM
  const endCell = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') endCell();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      endRow();
    } else cell += c;
  }
  if (cell || row.length) endRow();
  return rows;
}

/** Today + days as a Jalali date (yyyy/mm/dd, Latin digits) in Tehran, the way the date inputs take it. */
export function jdate(days: number) {
  const p = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(
    new Date(Date.now() + days * 864e5),
  );
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return `${g('year')}/${g('month')}/${g('day')}`;
}
/** Latin digits → Persian digits. */
export const faDigits = (s: string | number) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
/** A label matched exactly, with an optional « *» of required fields (the admin forms' style). */
export const LA = (scope: { getByLabel: (r: RegExp) => any }, name: string) => scope.getByLabel(new RegExp('^' + esc(name) + '( \\*)?$'));
