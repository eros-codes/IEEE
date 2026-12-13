import { describe, expect, it } from 'vitest';
import { eventPill, historyText } from './admin-events';

const now = Date.parse('2026-12-12T08:30:00Z');
const at = (h: number) => new Date(now + h * 3_600_000).toISOString();

describe('historyText', () => {
  it('names what an event has gathered, in Persian', () => {
    expect(historyText({ registrations: 8, certificates: 0, submissions: 0, scores: 14, attendance: 0 })).toBe('۸ ثبت‌نام، ۱۴ امتیاز مسابقه');
    expect(historyText({ registrations: 0, certificates: 0, submissions: 0, scores: 0, attendance: 0 })).toBe('');
  });
});

describe('eventPill', () => {
  const e = { status: 'published' as const, startsAt: at(24), endsAt: at(26) };
  it('archived wins; then draft and cancelled; then by date', () => {
    expect(eventPill({ ...e, archivedAt: at(-1) }, now)[0]).toBe('بایگانی');
    expect(eventPill({ ...e, status: 'draft' }, now)[0]).toBe('پیش‌نویس');
    expect(eventPill({ ...e, status: 'cancelled' }, now)[0]).toBe('لغو شد');
    expect(eventPill({ ...e, startsAt: at(-3), endsAt: at(-1) }, now)[0]).toBe('برگزار شد');
    expect(eventPill({ ...e, startsAt: at(-1), endsAt: at(1) }, now)[0]).toBe('در جریان');
    expect(eventPill(e, now)[0]).toBe('منتشرشده');
  });
  it('a series waiting for dates is not "held" after its last session', () => {
    expect(eventPill({ ...e, startsAt: at(-50), endsAt: at(-48), seriesOpen: true }, now)[0]).toBe('در جریان');
  });
});
