/** Formatting for the English landing (/en): Gregorian dates in Tehran time, toman amounts, English labels. */
import type { EventCard, EventType, SessionType, SpeakerRole } from './content-types';

const TZ = 'Asia/Tehran';
const F_MD = new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric' });
const F_MDY = new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric' });
const F_Y = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric' });
const F_D = new Intl.DateTimeFormat('en-US', { timeZone: TZ, day: 'numeric' });
const F_M = new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short' });
const F_T = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const F_WD = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' });

export const enDay = (iso: string) => F_D.format(new Date(iso));
export const enMonth = (iso: string) => F_M.format(new Date(iso));
export const enDate = (iso: string) => F_MDY.format(new Date(iso));
export const enYear = (iso: string) => F_Y.format(new Date(iso));

/** "Dec 5, 2026", or "Nov 23–25, 2026" / "Nov 30 – Dec 2, 2026" for several days. */
export function enRange(startIso: string, endIso: string): string {
  const a = new Date(startIso);
  const b = new Date(endIso);
  if (F_MDY.format(a) === F_MDY.format(b)) return F_MDY.format(a);
  const sameYear = F_Y.format(a) === F_Y.format(b);
  if (sameYear && F_M.format(a) === F_M.format(b)) return `${F_MD.format(a)}–${F_D.format(b)}, ${F_Y.format(b)}`;
  return sameYear ? `${F_MD.format(a)} – ${F_MD.format(b)}, ${F_Y.format(b)}` : `${F_MDY.format(a)} – ${F_MDY.format(b)}`;
}

/** "Part 1 of 5 held" / "A series in 5 parts" for a series; null for a normal event. */
export function seriesLineEn(e: Pick<EventCard, 'plannedSessions' | 'partsHeld'>): string | null {
  if (!e.plannedSessions) return null;
  return e.partsHeld > 0 ? `Part ${e.partsHeld} of ${e.plannedSessions} held` : `A series in ${e.plannedSessions} parts`;
}

/** When, in one line: the next part of a running series (or that it has no date yet), else the date range. */
export function whenLineEn(e: Pick<EventCard, 'seriesOpen' | 'nextSessionAt' | 'startsAt' | 'endsAt' | 'status'>): string {
  if (e.seriesOpen && e.status !== 'cancelled') return e.nextSessionAt ? `Next part: ${enDate(e.nextSessionAt)}` : 'Next part: date to be announced';
  return enRange(e.startsAt, e.endsAt);
}

/** Jalali founding year (1388) → Gregorian (2009); a Gregorian year passes through; null when there is none. */
export function gregorianYear(y: string): number | null {
  const n = Number(y);
  return n > 1300 && n < 1500 ? n + 621 : n || null;
}

/** Rials (bigint as string) → "890,000 Toman". */
export function enToman(rials: string | number | bigint): string {
  return `${(BigInt(rials) / 10n).toLocaleString('en-US')} Toman`;
}
export const isFreeAmount = (rials: string | number | bigint | null | undefined) => rials !== null && rials !== undefined && BigInt(rials) === 0n;

export const TYPE_EN: Record<EventType, string> = {
  workshop: 'Workshop',
  class: 'Class',
  conference: 'Conference',
  competition: 'Competition',
  webinar: 'Webinar',
  visit: 'Field trip',
  other: 'Event',
};
export const LEVEL_EN = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' } as const;

export function typeLineEn(e: Pick<EventCard, 'eventType' | 'isTeamBased' | 'isOnline'>): string {
  return [TYPE_EN[e.eventType] ?? 'Event', e.isTeamBased && 'Teams', e.isOnline && 'Online'].filter(Boolean).join(' · ');
}
/** Team events: every member registers and pays for themselves, so the price is per person. */
export function priceLabelEn(e: Pick<EventCard, 'price' | 'isTeamBased'>): string {
  if (isFreeAmount(e.price)) return 'Free';
  return enToman(e.price) + (e.isTeamBased ? ' / person' : '');
}

/** True when a string has Persian/Arabic letters (an English page leaves those out rather than mixing scripts). */
export const hasPersian = (s: string | null | undefined) => !!s && /[؀-ۿ]/.test(s);
/** The English text if the admin filled it in (and it really is English), otherwise null. */
export const en = (s: string | null | undefined) => (s && s.trim() && !hasPersian(s) ? s.trim() : null);

/** An event's state on its card and page. */
export const PHASE_EN = { upcoming: 'Upcoming', ongoing: 'Happening now', past: 'Held', cancelled: 'Cancelled' } as const;

/** The English twin of a link to a Persian page with one (/events/x → /en/events/x). */
export const enHref = (path: string) => `/en${path}`;

/** The branch's name on the English pages. */
export const EN_NAME = 'IEEE Student Branch, University of Tabriz';
/** og() for an English page: English site name and locale. */
export const enOg = { siteName: EN_NAME, locale: 'en_US', alternateLocale: 'fa_IR' } as const;

/** "4:30 PM" and "Wed", Tehran time. */
export const enTime = (iso: string) => F_T.format(new Date(iso));
export const enWeekday = (iso: string) => F_WD.format(new Date(iso));

export const ROLE_EN: Record<SpeakerRole, string> = { speaker: 'Speaker', instructor: 'Instructor', judge: 'Judge', mentor: 'Mentor', host: 'Host' };
export const SESSION_EN: Record<SessionType, string> = { session: 'Session', talk: 'Talk', panel: 'Panel', workshop: 'Workshop', break: 'Break', ceremony: 'Ceremony' };

/** "12 photos · 1 video" */
export const mediaCountEn = (a: { photoCount: number; videoCount: number }) =>
  [a.photoCount && `${a.photoCount} ${a.photoCount === 1 ? 'photo' : 'photos'}`, a.videoCount && `${a.videoCount} ${a.videoCount === 1 ? 'video' : 'videos'}`]
    .filter(Boolean)
    .join(' · ');
