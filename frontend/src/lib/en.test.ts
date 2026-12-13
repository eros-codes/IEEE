import { describe, expect, it } from 'vitest';
import { en, enRange, enToman, gregorianYear, hasPersian, priceLabelEn, seriesLineEn, typeLineEn, whenLineEn } from './en';

describe('English text', () => {
  it('en(): only text that is really English', () => {
    expect(en(' IEEE Day 2025 ')).toBe('IEEE Day 2025');
    expect(en('جشن IEEE')).toBeNull();
    expect(en('')).toBeNull();
    expect(en(null)).toBeNull();
    expect(hasPersian('Tabriz ۱۴۰۵')).toBe(true);
  });
  it('the founding year in Gregorian', () => {
    expect(gregorianYear('1388')).toBe(2009);
    expect(gregorianYear('2009')).toBe(2009);
    expect(gregorianYear('')).toBeNull();
  });
});

describe('English dates and labels', () => {
  it('ranges: one day, several days, across months and years', () => {
    expect(enRange('2026-12-05T08:30:00Z', '2026-12-05T10:00:00Z')).toBe('Dec 5, 2026');
    expect(enRange('2026-11-23T06:00:00Z', '2026-11-25T12:00:00Z')).toBe('Nov 23–25, 2026');
    expect(enRange('2026-11-30T06:00:00Z', '2026-12-02T12:00:00Z')).toBe('Nov 30 – Dec 2, 2026');
    expect(enRange('2026-12-30T06:00:00Z', '2027-01-02T12:00:00Z')).toBe('Dec 30, 2026 – Jan 2, 2027');
  });
  it('a date is the Tehran day, not UTC', () => expect(enRange('2026-12-04T21:00:00Z', '2026-12-04T22:00:00Z')).toBe('Dec 5, 2026'));
  it('money, type and price', () => {
    expect(enToman('8900000')).toBe('890,000 Toman');
    expect(typeLineEn({ eventType: 'competition', isTeamBased: true, isOnline: false })).toBe('Competition · Teams');
    expect(priceLabelEn({ price: '0', isTeamBased: false })).toBe('Free');
    expect(priceLabelEn({ price: '5000000', isTeamBased: true })).toBe('500,000 Toman / person');
  });
  it('series', () => {
    expect(seriesLineEn({ plannedSessions: 5, partsHeld: 1 })).toBe('Part 1 of 5 held');
    expect(seriesLineEn({ plannedSessions: 5, partsHeld: 0 })).toBe('A series in 5 parts');
    const base = { seriesOpen: true, nextSessionAt: null, startsAt: '2026-12-05T08:30:00Z', endsAt: '2026-12-05T10:00:00Z', status: 'published' as const };
    expect(whenLineEn(base)).toBe('Next part: date to be announced');
    expect(whenLineEn({ ...base, nextSessionAt: '2026-12-19T08:30:00Z' })).toBe('Next part: Dec 19, 2026');
    expect(whenLineEn({ ...base, seriesOpen: false })).toBe('Dec 5, 2026');
  });
});
