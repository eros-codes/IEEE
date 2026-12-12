/** Labels and small rules for events, shared by server and client components. */
import type { EventCard, EventType, RegState, RegStatus, SessionType, SpeakerRole } from './content-types';
import { faDigits, isFree, toman } from './fa';

export const TYPE_LABEL: Record<EventType, string> = {
  workshop: 'کارگاه',
  class: 'کلاس',
  conference: 'همایش',
  competition: 'مسابقه',
  webinar: 'وبینار',
  visit: 'بازدید',
  other: 'رویداد',
};

/** The filter chips of /events, in the design's order. */
export const TYPE_FILTERS: { value: EventType | ''; label: string }[] = [
  { value: '', label: 'همه' },
  { value: 'workshop', label: 'کارگاه' },
  { value: 'class', label: 'کلاس چندجلسه‌ای' },
  { value: 'conference', label: 'همایش' },
  { value: 'competition', label: 'مسابقه' },
  { value: 'webinar', label: 'وبینار' },
  { value: 'visit', label: 'بازدید' },
];

export const SESSION_LABEL: Record<SessionType, string> = {
  session: 'جلسه',
  talk: 'سخنرانی',
  panel: 'پنل',
  workshop: 'کارگاه',
  break: 'استراحت',
  ceremony: 'مراسم',
};

export const ROLE_LABEL: Record<SpeakerRole, string> = {
  speaker: 'سخنران',
  instructor: 'مدرس',
  judge: 'داور',
  mentor: 'منتور',
  host: 'مجری',
};

export const LEVEL_LABEL = { beginner: 'مقدماتی', intermediate: 'متوسط', advanced: 'پیشرفته' } as const;

export const REG_STATUS_LABEL: Record<RegStatus, string> = {
  confirmed: 'ثبت‌نام قطعی',
  pending_payment: 'منتظر پرداخت',
  waitlisted: 'لیست انتظار',
  cancelled: 'لغو شده',
};

export type Phase = 'upcoming' | 'ongoing' | 'past' | 'cancelled';

export function phaseOf(e: Pick<EventCard, 'status' | 'startsAt' | 'endsAt'>, now = Date.now()): Phase {
  if (e.status === 'cancelled') return 'cancelled';
  if (new Date(e.endsAt).getTime() <= now) return 'past';
  if (new Date(e.startsAt).getTime() <= now) return 'ongoing';
  return 'upcoming';
}

export const PHASE_LABEL: Record<Phase, string> = { upcoming: 'پیش‌رو', ongoing: 'در جریان', past: 'برگزار شد', cancelled: 'لغو شد' };

/** Tehran calendar day number of a moment (Iran keeps +03:30 all year). */
const tehranDay = (ms: number) => Math.floor((ms + 3.5 * 3_600_000) / 86_400_000);

/** "روز ۲ از ۳" for an event that runs over several calendar days and is running now. */
export function ongoingDay(e: Pick<EventCard, 'startsAt' | 'endsAt'>, now = Date.now()): string | null {
  const first = tehranDay(new Date(e.startsAt).getTime());
  const total = tehranDay(new Date(e.endsAt).getTime() - 1) - first + 1;
  if (total < 2) return null;
  const n = Math.min(total, Math.max(1, tehranDay(now) - first + 1));
  return `روز ${faDigits(n)} از ${faDigits(total)}`;
}

/** The small copper line above a card's title: "مسابقه · تیمی", "وبینار · آنلاین", "کلاس ۶ جلسه‌ای". */
export function typeLine(e: Pick<EventCard, 'eventType' | 'isTeamBased' | 'isOnline'>, sessions?: number): string {
  const parts: string[] = [];
  if (e.eventType === 'class' && sessions && sessions > 1) parts.push(`کلاس ${faDigits(sessions)} جلسه‌ای`);
  else parts.push(TYPE_LABEL[e.eventType]);
  if (e.isTeamBased) parts.push('تیمی');
  if (e.isOnline) parts.push('آنلاین');
  return parts.join(' · ');
}

/** "رایگان", "۱۵۰,۰۰۰ تومان", "۱۲۵,۰۰۰ تومان / نفر" (team events: every member registers and pays for themselves). */
export function priceLabel(e: Pick<EventCard, 'price' | 'isTeamBased'>): string {
  if (isFree(e.price)) return 'رایگان';
  return toman(e.price) + (e.isTeamBased ? ' / نفر' : '');
}

/** Seats taken and the capacity, or null when there is no limit. */
export function seats(e: Pick<EventCard, 'capacity' | 'registration'>): { taken: number; capacity: number } | null {
  if (!e.capacity) return null;
  const left = e.registration.seatsLeft ?? e.capacity;
  return { taken: Math.max(0, e.capacity - left), capacity: e.capacity };
}

export const REG_STATE_LABEL: Record<RegState, string> = {
  open: 'ثبت‌نام باز است',
  waitlist: 'ظرفیت پر؛ لیست انتظار',
  full: 'ظرفیت تکمیل شد',
  closed: 'ثبت‌نام بسته شد',
  not_open: 'ثبت‌نام هنوز شروع نشده',
  walk_in: 'ورود آزاد',
  ended: 'برگزار شد',
  cancelled: 'لغو شد',
};

export const canRegister = (s: RegState) => s === 'open' || s === 'waitlist';

/** "/events/slug" */
export const eventHref = (slug: string) => `/events/${encodeURIComponent(slug)}`;
