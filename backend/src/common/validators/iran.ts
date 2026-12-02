import { registerDecorator, ValidationOptions } from 'class-validator';

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
/** "۰۹۱۲..." → "0912..." */
export function toLatinDigits(s: string): string {
  return s.replace(/[۰-۹٠-٩]/g, (d) => String(FA_DIGITS.indexOf(d) >= 0 ? FA_DIGITS.indexOf(d) : AR_DIGITS.indexOf(d)));
}

/** Accepts 0912…, 912…, +98912…, 0098912…, Persian digits → returns 09xxxxxxxxx or null. */
export function normalizeIranMobile(input: string): string | null {
  const d = toLatinDigits(String(input)).replace(/[\s\-()]/g, '');
  const m = d.match(/^(?:\+98|0098|98|0)?(9\d{9})$/);
  return m ? `0${m[1]}` : null;
}

/** کد ملی checksum. */
export function isValidNationalCode(input: string): boolean {
  const c = toLatinDigits(String(input));
  if (!/^\d{10}$/.test(c) || /^(\d)\1{9}$/.test(c)) return false;
  const sum = [...c.slice(0, 9)].reduce((s, d, i) => s + Number(d) * (10 - i), 0);
  const r = sum % 11;
  const check = Number(c[9]);
  return r < 2 ? check === r : check === 11 - r;
}

export const isValidPostalCode = (s: string) => /^[1-9]\d{9}$/.test(toLatinDigits(s)) && !/(\d)\1{4}/.test(toLatinDigits(s).slice(0, 5));

function make(name: string, test: (v: unknown) => boolean, message: string) {
  return (opts?: ValidationOptions) => (obj: object, prop: string) =>
    registerDecorator({ name, target: obj.constructor, propertyName: prop, options: { message, ...opts }, validator: { validate: test } });
}
export const IsIranMobile = make('isIranMobile', (v) => typeof v === 'string' && normalizeIranMobile(v) !== null, 'شمارهٔ موبایل معتبر نیست');
export const IsNationalCode = make('isNationalCode', (v) => typeof v === 'string' && isValidNationalCode(v), 'کد ملی معتبر نیست');
export const IsPostalCode = make('isPostalCode', (v) => typeof v === 'string' && isValidPostalCode(v), 'کد پستی معتبر نیست');
