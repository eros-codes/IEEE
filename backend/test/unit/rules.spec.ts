/**
 * Unit tests for the pure rules: no database, no server, milliseconds to run. The e2e suites test the same rules
 * through HTTP; these pin down the edge cases that are tedious to reach that way.
 */
import { csvCell } from '../../src/events/registrations-admin.service';
import { regState } from '../../src/events/events.service';
import { isOver, seriesOpenFor } from '../../src/events/series';
import { priceAfterDiscount } from '../../src/events/registrations.service';
import { isValidIban } from '../../src/earnings/earnings.service';
import { frozen, phase, shuffle, stored, tieAtLastSeat, type Election } from '../../src/elections/election-rules';
import { isValidNationalCode, isValidPostalCode, normalizeIranMobile, toLatinDigits } from '../../src/common/validators/iran';
import { slugify, SLUG_RE } from '../../src/common/utils/slug';
import { ipList } from '../../src/setup';
import { MIN_PAYMENT_RIALS } from '../../src/payments/payments.service';

describe('priceAfterDiscount', () => {
  const pct = (percentOff: number) => ({ percentOff, amountOff: null });
  const fixed = (amountOff: bigint) => ({ percentOff: null, amountOff });

  it('takes a percentage, rounding the discount down to the rial', () => {
    expect(priceAfterDiscount(1_000_000n, pct(30))).toBe(700_000n);
    expect(priceAfterDiscount(999_999n, pct(33))).toBe(999_999n - 329_999n); // 329999.67 → 329999 off
  });
  it('takes a fixed amount, never below zero', () => {
    expect(priceAfterDiscount(1_000_000n, fixed(250_000n))).toBe(750_000n);
    expect(priceAfterDiscount(1_000_000n, fixed(5_000_000n))).toBe(0n);
  });
  it('100% off is free; a tiny remainder is raised to the gateway minimum', () => {
    expect(priceAfterDiscount(1_000_000n, pct(100))).toBe(0n);
    expect(priceAfterDiscount(1_000_000n, fixed(1_000_000n - 10n))).toBe(MIN_PAYMENT_RIALS);
    expect(priceAfterDiscount(MIN_PAYMENT_RIALS, pct(0))).toBe(MIN_PAYMENT_RIALS);
  });
});

describe('regState', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  const h = (n: number) => new Date(now.getTime() + n * 3_600_000);
  const ev = (over: Partial<Parameters<typeof regState>[0]> = {}) => ({
    status: 'published',
    startsAt: h(48),
    endsAt: h(50),
    registrationOpensAt: null,
    registrationClosesAt: null,
    capacity: 10,
    hasWaitlist: false,
    registrationRequired: true,
    seriesOpen: false,
    ...over,
  });

  it('open, with seats left', () => expect(regState(ev(), 3, now)).toMatchObject({ state: 'open', seatsLeft: 7 }));
  it('full, or waitlist when the event has one', () => {
    expect(regState(ev(), 10, now).state).toBe('full');
    expect(regState(ev({ hasWaitlist: true }), 12, now)).toMatchObject({ state: 'waitlist', seatsLeft: 0 });
  });
  it('no capacity = never full', () => expect(regState(ev({ capacity: null }), 999, now)).toMatchObject({ state: 'open', seatsLeft: null }));
  it('not open yet / closed / ended / cancelled — in that order of precedence', () => {
    expect(regState(ev({ registrationOpensAt: h(1) }), 0, now).state).toBe('not_open');
    expect(regState(ev({ registrationClosesAt: h(-1) }), 0, now).state).toBe('closed');
    expect(regState(ev({ startsAt: h(-1) }), 0, now).state).toBe('closed'); // closes when it starts, by default
    expect(regState(ev({ startsAt: h(-3), endsAt: h(-1) }), 0, now).state).toBe('ended');
    expect(regState(ev({ status: 'cancelled', endsAt: h(-1) }), 0, now).state).toBe('cancelled');
  });
  it('open entry: walk_in until it ends, whatever the dates and seats say', () => {
    const walkIn = (over: Partial<Parameters<typeof regState>[0]> = {}) => ev({ registrationRequired: false, ...over });
    expect(regState(walkIn(), 10, now).state).toBe('walk_in');
    expect(regState(walkIn({ startsAt: h(-1) }), 0, now).state).toBe('walk_in'); // no deadline: it never "closes"
    expect(regState(walkIn({ startsAt: h(-3), endsAt: h(-1) }), 0, now).state).toBe('ended');
    expect(regState(walkIn({ status: 'cancelled' }), 0, now).state).toBe('cancelled');
  });
  it('a series waiting for the dates of its later parts is not over after its last scheduled session', () => {
    const held = { startsAt: h(-3), endsAt: h(-1) };
    expect(regState(ev({ ...held, registrationRequired: false, seriesOpen: true }), 0, now).state).toBe('walk_in');
    expect(regState(ev({ ...held, seriesOpen: true }), 0, now).state).toBe('closed'); // registration still closes when it starts
    expect(regState(ev({ ...held, seriesOpen: true, status: 'cancelled' }), 0, now).state).toBe('cancelled');
  });
});

describe('series', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  const part = (sessionType = 'session') => ({ sessionType });
  it('open while fewer parts exist than planned; breaks are not parts', () => {
    expect(seriesOpenFor(5, [part()])).toBe(true);
    expect(seriesOpenFor(2, [part(), part('break')])).toBe(true);
    expect(seriesOpenFor(2, [part(), part('talk')])).toBe(false);
    expect(seriesOpenFor(null, [part()])).toBe(false);
  });
  it('over = after the last session and not an open series', () => {
    const past = new Date(now.getTime() - 1);
    expect(isOver({ endsAt: past, seriesOpen: false }, now)).toBe(true);
    expect(isOver({ endsAt: past, seriesOpen: true }, now)).toBe(false);
    expect(isOver({ endsAt: now, seriesOpen: false }, now)).toBe(true);
  });
});

describe('elections', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  const h = (n: number) => new Date(now.getTime() + n * 3_600_000);
  const el = (over: Partial<Election> = {}) =>
    ({ status: 'candidacy', resultsPublishedAt: null, candidacyOpensAt: h(-10), candidacyClosesAt: h(-1), votingStartsAt: h(1), votingEndsAt: h(5), ...over }) as Election;

  it('phase follows the clock; draft and published win', () => {
    expect(phase(el({ status: 'draft', votingStartsAt: h(-1) }), now)).toBe('draft');
    expect(phase(el({ candidacyClosesAt: h(1), votingStartsAt: h(2) }), now)).toBe('candidacy');
    expect(phase(el(), now)).toBe('upcoming'); // between candidacy and voting
    expect(phase(el({ votingStartsAt: h(-1) }), now)).toBe('voting');
    expect(phase(el({ votingStartsAt: h(-5), votingEndsAt: h(0) }), now)).toBe('closed'); // the end itself is closed
    expect(phase(el({ votingStartsAt: h(-5), votingEndsAt: h(-1), resultsPublishedAt: h(-0.5) }), now)).toBe('published');
  });
  it('stored status has no "upcoming"; the rules freeze once voting starts', () => {
    expect(stored('upcoming')).toBe('candidacy');
    expect(['draft', 'upcoming', 'candidacy'].map((p) => frozen(p as never))).toEqual([false, false, false]);
    expect(['voting', 'closed', 'published'].map((p) => frozen(p as never))).toEqual([true, true, true]);
  });
  it('a tie at the last seat is detected only when it decides who gets in', () => {
    const v = (...votes: number[]) => votes.map((n) => ({ votes: n }));
    expect(tieAtLastSeat(v(9, 7, 7, 3), 2)).toBe(true); // 7 and 7 for the 2nd seat
    expect(tieAtLastSeat(v(9, 7, 7, 3), 3)).toBe(false); // both get in
    expect(tieAtLastSeat(v(9, 9, 2), 1)).toBe(true);
    expect(tieAtLastSeat(v(5), 3)).toBe(false); // fewer candidates than seats
  });
  it('shuffle keeps every element (and never mutates the input)', () => {
    const a = [1, 2, 3, 4, 5, 6, 7, 8];
    const s = shuffle(a);
    expect([...s].sort()).toEqual(a);
    expect(a).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('Iranian identifiers', () => {
  it('IBAN: format and mod-97 check', () => {
    expect(isValidIban('IR062960000000100324200001')).toBe(true);
    expect(isValidIban('ir06 2960 0000 0010 0324 2000 01')).toBe(true);
    expect(isValidIban('IR062960000000100324200002')).toBe(false); // one digit off
    expect(isValidIban('DE89370400440532013000')).toBe(false); // valid German IBAN, not Iranian
  });
  it('national code checksum, all-same digits refused', () => {
    expect(isValidNationalCode('0499370899')).toBe(true);
    expect(isValidNationalCode('۰۴۹۹۳۷۰۸۹۹')).toBe(true);
    expect(isValidNationalCode('0499370898')).toBe(false);
    expect(isValidNationalCode('1111111111')).toBe(false);
  });
  it('mobile numbers in every common form', () => {
    for (const m of ['09121234567', '9121234567', '+989121234567', '00989121234567', '۰۹۱۲ ۱۲۳-۴۵۶۷']) expect(normalizeIranMobile(m)).toBe('09121234567');
    for (const m of ['0812345678', '091212345678', '+19121234567']) expect(normalizeIranMobile(m)).toBeNull();
  });
  it('postal code and digits', () => {
    expect(isValidPostalCode('5166616471')).toBe(true);
    expect(isValidPostalCode('0166616471')).toBe(false);
    expect(isValidPostalCode('1111116471')).toBe(false); // the first five digits all the same
    expect(toLatinDigits('۱۲۳٤٥٦')).toBe('123456');
  });
});

describe('slugs', () => {
  it('keeps Persian letters, unifies Arabic forms, drops the rest', () => {
    expect(slugify('جشن روز IEEE ۱۴۰۵')).toBe('جشن-روز-ieee-1405');
    expect(slugify('كارگاه  يادگيري!!')).toBe('کارگاه-یادگیری');
    expect(slugify('—Hello, World—')).toBe('hello-world');
  });
  it('what slugify makes is a valid slug', () => {
    for (const t of ['جشن روز IEEE ۱۴۰۵', 'A  B', 'x-y-z', 'تست‌نیم‌فاصله']) expect(SLUG_RE.test(slugify(t))).toBe(true);
  });
});

describe('CSV export cells', () => {
  it('quotes when needed and defuses spreadsheet formulas', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('+98912')).toBe(`"'+98912"`);
    expect(csvCell('\t=1+1')).toBe(`"'\t=1+1"`); // Excel skips the tab and runs the rest
    expect(csvCell(null)).toBe('');
  });
});

describe('ADMIN_ALLOWED_IPS', () => {
  it('parses addresses and ranges; refuses garbage', () => {
    const l = ipList('10.0.0.0/8, 192.168.1.5, ::1')!;
    expect(l.check('10.2.3.4', 'ipv4')).toBe(true);
    expect(l.check('192.168.1.5', 'ipv4')).toBe(true);
    expect(l.check('192.168.1.6', 'ipv4')).toBe(false);
    expect(l.check('::1', 'ipv6')).toBe(true);
    expect(ipList('')).toBeNull();
    expect(() => ipList('10.0.0.0/8, not-an-ip')).toThrow(/ADMIN_ALLOWED_IPS/);
  });
});

describe('tehranToday', () => {
  it("is Tehran's date, also between 00:00 and 03:30 when the UTC date is still yesterday", () => {
    const { tehranToday } = require('../../src/common/utils/date') as typeof import('../../src/common/utils/date');
    expect(tehranToday(new Date('2026-12-13T20:29:00Z')).toISOString()).toBe('2026-12-13T00:00:00.000Z'); // 23:59
    expect(tehranToday(new Date('2026-12-13T20:31:00Z')).toISOString()).toBe('2026-12-14T00:00:00.000Z'); // 00:01
    expect(tehranToday(new Date('2026-12-14T09:00:00Z')).toISOString()).toBe('2026-12-14T00:00:00.000Z');
  });

  it('an issue dated today is out from Tehran midnight: its day is compared with that date, not the UTC clock', () => {
    const { live } = require('../../src/content/publications.service') as typeof import('../../src/content/publications.service');
    jest.useFakeTimers({ now: new Date('2026-12-13T21:00:00Z') }); // 00:30 on the 14th in Tehran
    try {
      expect(live().OR[1]).toEqual({ publishedAt: { lte: new Date('2026-12-14T00:00:00Z') } });
    } finally {
      jest.useRealTimers();
    }
  });
});
