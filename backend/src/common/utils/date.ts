/**
 * Today's date in Tehran, the way a date column takes it (UTC midnight of that day). `new Date().toISOString()`
 * gives the UTC date, which is still the day before between 00:00 and 03:30 Tehran time.
 */
export function tehranToday(now = new Date()): Date {
  return new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(now));
}

/** A calendar day (a DATE column: UTC midnight) in Persian, e.g. «۱ بهمن ۱۴۰۵», for SMS text. */
export function jalaliDay(day: Date): string {
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'long', timeZone: 'UTC' }).format(day);
}
