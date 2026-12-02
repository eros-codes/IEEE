/** Formatting for the English landing (/en): Gregorian dates in Tehran time, toman amounts, English labels. */
import type { EventCard, EventType } from './content-types';

const TZ = 'Asia/Tehran';
const F_MD = new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric' });
const F_MDY = new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric' });
const F_Y = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric' });
const F_D = new Intl.DateTimeFormat('en-US', { timeZone: TZ, day: 'numeric' });
const F_M = new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short' });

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
