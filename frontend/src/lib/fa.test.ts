import { describe, expect, it } from 'vitest';
import { dateRange, faDigits, isFree, isoToJalali, toman } from './fa';

describe('Persian formats', () => {
  it('digits and toman', () => {
    expect(faDigits('2026-12')).toBe('۲۰۲۶-۱۲');
    expect(toman('15000000')).toBe('۱,۵۰۰,۰۰۰ تومان');
    expect(toman('15000000', false)).toBe('۱,۵۰۰,۰۰۰');
    expect(toman(null)).toBe('');
    expect(isFree('0')).toBe(true);
    expect(isFree(null)).toBe(false);
  });
  it('calendar dates (stored at UTC midnight) to Jalali, as written', () => {
    expect(isoToJalali('2025-10-09')).toMatchObject({ y: 1404, m: 7, d: 17 });
    expect(isoToJalali('1984-07-02T00:00:00.000Z')).toMatchObject({ y: 1363, m: 4, d: 11 });
    expect(isoToJalali(null)).toBeNull();
  });
  it('ranges: one day with its time, several days, across months', () => {
    expect(dateRange('2026-12-05T08:30:00Z', '2026-12-05T10:00:00Z')).toBe('۱۴ آذر ۱۴۰۵، ۱۲:۰۰');
    expect(dateRange('2026-12-05T08:30:00Z', '2026-12-05T10:00:00Z', false)).toBe('۱۴ آذر ۱۴۰۵');
    expect(dateRange('2026-12-06T05:30:00Z', '2026-12-10T12:00:00Z')).toBe('۱۵ تا ۱۹ آذر ۱۴۰۵');
    expect(dateRange('2026-11-19T05:30:00Z', '2026-11-24T12:00:00Z')).toBe('۲۸ آبان تا ۳ آذر ۱۴۰۵');
  });
});
