/**
 * Today's date in Tehran, the way a date column takes it (UTC midnight of that day). `new Date().toISOString()`
 * gives the UTC date, which is still the day before between 00:00 and 03:30 Tehran time.
 */
export function tehranToday(now = new Date()): Date {
  return new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(now));
}
