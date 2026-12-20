import { describe, expect, it } from 'vitest';
import type { EventCard } from '@/lib/content-types';
import { HOME_LOCALES } from './locale';

const { fa: FA, en: EN } = HOME_LOCALES;
const ev = (over: Partial<EventCard> = {}) =>
  ({
    titleFa: 'کارگاه',
    titleEn: null,
    venueFa: 'کلاس ۲۰۳',
    venueEn: null,
    isOnline: false,
    eventType: 'workshop',
    isTeamBased: false,
    price: '0',
    status: 'published',
    registration: { state: 'open', seatsLeft: null, closesAt: '' },
    ...over,
  }) as EventCard;
const award = (over: object) =>
  ({ id: '1', titleFa: 'غرفهٔ برتر شب علم', titleEn: null, rankLabelFa: 'غرفهٔ برتر', rankLabelEn: null, competitionName: 'شب علم', achievedAt: '2026-12-10', ...over }) as never;

describe('what each language shows', () => {
  it('the English page lists only items with English text; the Persian page lists everything', () => {
    expect(EN.shows.event(ev())).toBe(false);
    expect(EN.shows.event(ev({ titleEn: 'PCB workshop' }))).toBe(true);
    expect(EN.shows.event(ev({ titleEn: 'کارگاه' }))).toBe(false); // Persian typed into the English field
    expect(FA.shows.event(ev())).toBe(true);
  });
  it('an English event without an English venue shows no place rather than the Persian one', () => {
    expect(EN.events.where(ev({ titleEn: 'PCB' }))).toBeNull();
    expect(EN.events.where(ev({ isOnline: true }))).toBe('Online');
    expect(FA.events.where(ev())).toBe('کلاس ۲۰۳');
  });
});

describe('event tags', () => {
  it('phase first, then the registration state', () => {
    expect(FA.events.state(ev(), 'upcoming', false)).toBe('ثبت‌نام باز، ');
    expect(FA.events.state(ev({ registration: { state: 'walk_in', seatsLeft: null, closesAt: '' } }), 'upcoming', false)).toBe('ورود آزاد، ');
    expect(FA.events.state(ev(), 'ongoing', false)).toBe('در جریان، ');
    expect(FA.events.state(ev(), 'cancelled', false)).toBe('لغو شد، ');
    expect(FA.events.state(ev(), 'upcoming', true)).toBe('برگزار شد، ');
    expect(EN.events.state(ev(), 'past', false)).toBe('Held · ');
    expect(EN.events.state(ev(), 'cancelled', false)).toBe('Cancelled · ');
  });
});

describe('awards', () => {
  it('Persian: rank, competition, Jalali year', () => {
    expect(FA.hero.award(award({}))).toEqual({ main: 'غرفهٔ برتر', where: 'شب علم', year: '۱۴۰۵' });
  });
  it('English: a Persian competition name stays off the page; the English title says where; no repeats', () => {
    expect(EN.hero.award(award({ rankLabelEn: 'Best booth', titleEn: 'University of Tabriz Science Night' }))).toEqual({
      main: 'Best booth',
      where: 'University of Tabriz Science Night',
      year: '2026',
    });
    expect(EN.hero.award(award({ titleEn: 'Best paper' }))).toMatchObject({ main: 'Best paper', where: null });
    expect(EN.hero.award(award({ rankLabelEn: 'First place', competitionName: 'IEEE R8 SPC' }))).toMatchObject({ where: 'IEEE R8 SPC' });
  });
});

describe('words that depend on a number', () => {
  it('English plurals', () => {
    const course = { level: null, seconds: 3600, lessons: 1, instructors: [] } as never;
    expect(EN.courses.facts(course)).toBe('1 hr · 1 lesson');
    expect(EN.courses.facts({ ...(course as object), seconds: 7 * 3600, lessons: 12 } as never)).toBe('7 hrs · 12 lessons');
    expect(FA.courses.facts({ ...(course as object), seconds: 7 * 3600, lessons: 12 } as never)).toBe('۷ ساعت، ۱۲ جلسه');
  });
  it('the founding year in the lead', () => {
    expect(FA.hero.lead('1388')).toMatch(/^از سال ۱۳۸۸، /);
    expect(FA.hero.lead('')).toMatch(/^انجمن IEEE/);
    expect(EN.hero.lead('1388')).toMatch(/^Since 2009, electrical/);
    expect(EN.hero.lead('')).toMatch(/^Electrical/);
  });
});
