import { toGregorian, toJalaali, isValidJalaaliDate, jalaaliMonthLength } from 'jalaali-js';

/** Persian / Arabic-Indic digits → Latin (what the API expects). */
export function toLatinDigits(s: string): string {
  return s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** Latin digits → Persian, for display. */
export function faDigits(v: string | number): string {
  return String(v).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

/** "۰۹۱۲ ۱۲۳ ۴۵۶۷", "+989121234567", "9121234567" → "09121234567"; null if it isn't an Iranian mobile. */
export function normalizeMobile(input: string): string | null {
  let d = toLatinDigits(input).replace(/[\s\-()]/g, '');
  if (d.startsWith('+98')) d = '0' + d.slice(3);
  else if (d.startsWith('0098')) d = '0' + d.slice(4);
  else if (d.startsWith('98') && d.length === 12) d = '0' + d.slice(2);
  else if (d.startsWith('9') && d.length === 10) d = '0' + d;
  return /^09\d{9}$/.test(d) ? d : null;
}

/** 09121234567 → "0912 ••• 4567" */
export function maskMobile(phone: string): string {
  // wrapped in LTR isolates so "0912 ••• 4567" doesn't get flipped inside Persian sentences
  return phone.length === 11 ? `\u2066${phone.slice(0, 4)} ••• ${phone.slice(7)}\u2069` : phone;
}

/** Iranian national code checksum (same rule as the backend). */
export function isValidNationalCode(input: string): boolean {
  const code = toLatinDigits(input).trim();
  if (!/^\d{10}$/.test(code) || /^(\d)\1{9}$/.test(code)) return false;
  const check = Number(code[9]);
  const sum =
    code
      .slice(0, 9)
      .split('')
      .reduce((acc, d, i) => acc + Number(d) * (10 - i), 0) % 11;
  return sum < 2 ? check === sum : check === 11 - sum;
}

/** Same rule as the backend: 10 digits, no leading 0, no run of 5 equal digits at the start. */
export function isValidPostalCode(input: string): boolean {
  const c = toLatinDigits(input).replace(/[\s-]/g, '');
  return /^[1-9]\d{9}$/.test(c) && !/(\d)\1{4}/.test(c.slice(0, 5));
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
export const FA_NAME = /^[؀-ۿ‌\s]+$/;
export const EN_NAME = /^[A-Za-z][A-Za-z\s.'-]*$/;

export const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

export interface JDate {
  y: number;
  m: number; // 1..12
  d: number;
}

/** Today's Jalali year (in Tehran). */
export function jalaliYearNow(): number {
  const now = new Date();
  return toJalaali(now.getFullYear(), now.getMonth() + 1, now.getDate()).jy;
}

export function jalaliToIso({ y, m, d }: JDate): string | null {
  if (!isValidJalaaliDate(y, m, d)) return null;
  const g = toGregorian(y, m, d);
  return `${g.gy}-${String(g.gm).padStart(2, '0')}-${String(g.gd).padStart(2, '0')}`;
}

/** "1984-07-02" or a full ISO timestamp (dates are stored at UTC midnight) → Jalali parts. */
export function isoToJalali(iso: string | null | undefined): JDate | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  const j = toJalaali(Number(m[1]), Number(m[2]), Number(m[3]));
  return { y: j.jy, m: j.jm, d: j.jd };
}

export const monthLength = (y: number, m: number) => jalaaliMonthLength(y, m);

/** 1403/04/12 style, Persian digits. */
export function formatJalali(iso: string | null | undefined): string {
  const j = isoToJalali(iso);
  return j ? faDigits(`${j.y}/${String(j.m).padStart(2, '0')}/${String(j.d).padStart(2, '0')}`) : '—';
}

/** Date + time in Tehran, e.g. "۱۴۰۵/۰۹/۰۲ — ۱۸:۴۲". */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const time = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return `${date} — ${time}`;
}

/** "۳ روز پیش" */
export function timeAgo(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat('fa', { numeric: 'auto' });
  if (s < 60) return 'همین الان';
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86_400) return rtf.format(-Math.round(s / 3600), 'hour');
  if (s < 2_592_000) return rtf.format(-Math.round(s / 86_400), 'day');
  return formatJalali(iso);
}

/** "Mozilla/5.0 (Windows NT 10.0…) Chrome/…" → "Chrome · Windows" */
export function describeAgent(ua: string | null): string {
  if (!ua) return 'دستگاه ناشناخته';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'مرورگر';
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X/.test(ua)
            ? 'macOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : '';
  return os ? `${browser} · ${os}` : browser;
}

/* ------------------------------------------------------------------ money & dates for content pages */

/** Rials (bigint as string) → "۱۵۰,۰۰۰ تومان". */
export function toman(rials: string | number | bigint | null | undefined, unit = true): string {
  if (rials === null || rials === undefined) return '';
  const t = BigInt(rials) / 10n;
  const s = faDigits(t.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  return unit ? `${s} تومان` : s;
}
export const isFree = (rials: string | number | bigint | null | undefined) => rials !== null && rials !== undefined && BigInt(rials) === 0n;

const TZ = 'Asia/Tehran';
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-arabext', { timeZone: TZ, ...o });
const F_DM = fmt({ day: 'numeric', month: 'long' });
const F_DMY = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
const F_D = fmt({ day: 'numeric' });
const F_M = fmt({ month: 'long' });
const F_Y = fmt({ year: 'numeric' });
const F_WD = fmt({ weekday: 'long' });
const F_T = new Intl.DateTimeFormat('fa-IR', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: false });
const fa = (s: string) => faDigits(s); // Intl may still use Latin digits in some engines

/** "۲۸ آذر ۱۴۰۵" */
export const dateLong = (iso: string) => fa(F_DMY.format(new Date(iso)));
/** "۲۸ آذر" */
export const dateShort = (iso: string) => fa(F_DM.format(new Date(iso)));
/** "۹:۰۰" */
export const time = (iso: string) => fa(F_T.format(new Date(iso)));
export const weekday = (iso: string) => F_WD.format(new Date(iso));
export const dayNum = (iso: string) => fa(F_D.format(new Date(iso)));
export const monthName = (iso: string) => F_M.format(new Date(iso));
const yearOf = (iso: string) => fa(F_Y.format(new Date(iso)));
const sameDay = (a: string, b: string) => F_DMY.format(new Date(a)) === F_DMY.format(new Date(b));

/** "۲۸ آذر ۱۴۰۵ · ۹:۰۰" for one day, "۲ تا ۴ آذر ۱۴۰۵" for several, "۲۸ آبان تا ۳ آذر ۱۴۰۵" across months. */
export function dateRange(startIso: string, endIso: string, withTime = true): string {
  if (sameDay(startIso, endIso)) return withTime ? `${dateLong(startIso)} · ${time(startIso)}` : dateLong(startIso);
  const sameMonth = F_M.format(new Date(startIso)) === F_M.format(new Date(endIso)) && yearOf(startIso) === yearOf(endIso);
  if (sameMonth) return `${dayNum(startIso)} تا ${dayNum(endIso)} ${monthName(endIso)} ${yearOf(endIso)}`;
  return `${dateShort(startIso)} تا ${dateLong(endIso)}`;
}

/** "۲ روز و ۶ ساعت" until a moment (or null when passed). */
export function untilText(iso: string, now = Date.now()): string | null {
  let s = Math.floor((new Date(iso).getTime() - now) / 1000);
  if (s <= 0) return null;
  const d = Math.floor(s / 86_400);
  s -= d * 86_400;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s - h * 3600) / 60);
  if (d > 0) return h > 0 ? `${faDigits(d)} روز و ${faDigits(h)} ساعت` : `${faDigits(d)} روز`;
  if (h > 0) return m > 0 ? `${faDigits(h)} ساعت و ${faDigits(m)} دقیقه` : `${faDigits(h)} ساعت`;
  return `${faDigits(Math.max(1, m))} دقیقه`;
}

/** "۴۸:۱۵" for durations in seconds (podcasts). */
export function duration(sec: number | null | undefined): string {
  if (!sec) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return faDigits(h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`);
}

/** "آبان ۱۴۰۵", from a date-only value like the gallery's taken_at (no time zone shift). */
export function monthYear(iso: string | null | undefined): string {
  const j = isoToJalali(iso);
  return j ? `${JALALI_MONTHS[j.m - 1]} ${faDigits(j.y)}` : '';
}

const F_YM = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { timeZone: TZ, year: 'numeric', month: 'numeric' });
/** The Persian year and month (1..12) a moment falls in, in Tehran time. */
export function jalaliMonthOf(d: Date | string): { y: number; m: number } {
  const parts = F_YM.formatToParts(new Date(d));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get('year'), m: get('month') };
}

/** The last `n` Jalali months up to (and including) the month of `today`, oldest first. */
export function lastJalaliMonths(n: number, today: Date = new Date()): { y: number; m: number }[] {
  const now = jalaliMonthOf(today);
  const out: { y: number; m: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = now.y * 12 + (now.m - 1) - i; // months since year 0, so wrapping across years is just division
    out.push({ y: Math.floor(k / 12), m: (k % 12) + 1 });
  }
  return out;
}

/** Rials → a short toman figure for charts and cards: "۴۸٫۲ میلیون", "۹۵۰ هزار", "۱۲۰". */
export function tomanShort(rials: string | number | bigint): string {
  const t = Number(BigInt(rials) / 10n);
  const one = (n: number) => faDigits((Math.round(n * 10) / 10).toString()).replace('.', '٫');
  if (Math.abs(t) >= 1e9) return `${one(t / 1e9)} میلیارد`;
  if (Math.abs(t) >= 1e6) return `${one(t / 1e6)} میلیون`;
  if (Math.abs(t) >= 1e3) return `${one(t / 1e3)} هزار`;
  return faDigits(t.toString());
}

/* ------------------------------------------------------------------ date + time pickers (admin forms) */

const F_PARTS = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
  timeZone: TZ,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const tehranOf = (d: Date) => {
  const parts = F_PARTS.formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get('year'), m: get('month'), d: get('day'), hh: get('hour') % 24, mm: get('minute') };
};

/** A moment as a Jalali date and an "HH:MM" clock time, both in Tehran. */
export function tehranParts(iso: string | null | undefined): { date: JDate; time: string } | null {
  if (!iso) return null;
  const t = tehranOf(new Date(iso));
  if (!t.y) return null;
  return { date: { y: t.y, m: t.m, d: t.d }, time: `${String(t.hh).padStart(2, '0')}:${String(t.mm).padStart(2, '0')}` };
}

/** A Jalali date and "HH:MM" read as Tehran time → ISO timestamp (null if either is invalid). Works across Tehran's old summer-time years too. */
export function tehranToIso(date: JDate, clock: string): string | null {
  const c = /^(\d{1,2}):(\d{2})$/.exec(toLatinDigits(clock.trim()));
  if (!c || Number(c[1]) > 23 || Number(c[2]) > 59 || !isValidJalaaliDate(date.y, date.m, date.d)) return null;
  const g = toGregorian(date.y, date.m, date.d);
  const want = Date.UTC(g.gy, g.gm - 1, g.gd, Number(c[1]), Number(c[2]));
  let guess = want - 3.5 * 3_600_000;
  for (let i = 0; i < 2; i++) {
    const t = tehranOf(new Date(guess));
    const tg = toGregorian(t.y, t.m, t.d);
    guess += want - Date.UTC(tg.gy, tg.gm - 1, tg.gd, t.hh, t.mm);
  }
  return new Date(guess).toISOString();
}

/** "۱۴۰۵/۹/۱۴", "1405-09-14" → Jalali date (null if it isn't a real date). */
export function parseJalali(text: string): JDate | null {
  const m = /^\s*(\d{4})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*$/.exec(toLatinDigits(text));
  if (!m) return null;
  const j = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  return isValidJalaaliDate(j.y, j.m, j.d) ? j : null;
}
/** Jalali date → "۱۴۰۵/۰۹/۱۴". */
export const jalaliText = (j: JDate | null | undefined) => (j ? faDigits(`${j.y}/${String(j.m).padStart(2, '0')}/${String(j.d).padStart(2, '0')}`) : '');
