import { describe, expect, it } from 'vitest';
import { cardDate, liveNow, phaseOf, priceLabel, seriesLine, typeLine, whenLine } from './events';

const now = Date.parse('2026-12-12T08:30:00Z'); // 12:00 in Tehran
const at = (h: number) => new Date(now + h * 3_600_000).toISOString();
const ev = (over: object = {}) => ({
  status: 'published' as 'published' | 'cancelled',
  startsAt: at(24),
  endsAt: at(26),
  seriesOpen: false,
  plannedSessions: null as number | null,
  partsHeld: 0,
  nextSessionAt: null as string | null,
  ...over,
});

describe('phaseOf', () => {
  it('upcoming, ongoing, past and cancelled', () => {
    expect(phaseOf(ev(), now)).toBe('upcoming');
    expect(phaseOf(ev({ startsAt: at(-1), endsAt: at(1) }), now)).toBe('ongoing');
    expect(phaseOf(ev({ startsAt: at(-3), endsAt: at(-1) }), now)).toBe('past');
    expect(phaseOf(ev({ status: 'cancelled', startsAt: at(-3), endsAt: at(-1) }), now)).toBe('cancelled');
  });
  it('a series waiting for the dates of its later parts is ongoing after its last session, not past', () => {
    expect(phaseOf(ev({ startsAt: at(-50), endsAt: at(-48), seriesOpen: true }), now)).toBe('ongoing');
  });
  it('ends exactly at its end time', () => expect(phaseOf(ev({ startsAt: at(-2), endsAt: at(0) }), now)).toBe('past'));
});

describe('next session', () => {
  it('liveNow: a session that has started and not ended', () => {
    expect(liveNow(ev({ nextSessionAt: at(-0.5) }), now)).toBe(true);
    expect(liveNow(ev({ nextSessionAt: at(0.5) }), now)).toBe(false);
    expect(liveNow(ev(), now)).toBe(false);
  });
  it('cardDate: the next session when there is one, else the start', () => {
    expect(cardDate(ev({ nextSessionAt: at(5) }))).toBe(at(5));
    expect(cardDate(ev())).toBe(at(24));
  });
});

describe('series lines', () => {
  it('parts held out of planned; before the first part, the size of the series', () => {
    expect(seriesLine(ev({ plannedSessions: 5, partsHeld: 1 }))).toBe('قسمت ۱ از ۵ برگزار شد');
    expect(seriesLine(ev({ plannedSessions: 5 }))).toBe('سری ۵ قسمتی');
    expect(seriesLine(ev())).toBeNull();
  });
  it('when: the next part, its date not known yet, or the date range for anything else', () => {
    expect(whenLine(ev({ seriesOpen: true }))).toBe('زمان قسمت بعد اعلام می‌شود');
    expect(whenLine(ev({ seriesOpen: true, nextSessionAt: '2026-12-19T08:30:00Z' }))).toBe('قسمت بعد: ۲۸ آذر ۱۴۰۵، ۱۲:۰۰');
    // a cancelled series has no next part to announce
    expect(whenLine(ev({ seriesOpen: true, status: 'cancelled', startsAt: '2026-12-05T08:30:00Z', endsAt: '2026-12-05T10:00:00Z' }))).toBe('۱۴ آذر ۱۴۰۵، ۱۲:۰۰');
  });
});

describe('labels', () => {
  it('type line', () => {
    expect(typeLine({ eventType: 'workshop', isTeamBased: false, isOnline: false })).toBe('کارگاه');
    expect(typeLine({ eventType: 'competition', isTeamBased: true, isOnline: true })).toBe('مسابقه، تیمی، آنلاین');
    expect(typeLine({ eventType: 'class', isTeamBased: false, isOnline: false }, 6)).toBe('کلاس ۶ جلسه‌ای');
  });
  it('price in toman, per person for team events', () => {
    expect(priceLabel({ price: '0', isTeamBased: false })).toBe('رایگان');
    expect(priceLabel({ price: '1500000', isTeamBased: false })).toBe('۱۵۰,۰۰۰ تومان');
    expect(priceLabel({ price: '5000000', isTeamBased: true })).toBe('۵۰۰,۰۰۰ تومان / نفر');
  });
});
