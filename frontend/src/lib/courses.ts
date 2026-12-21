/** Small rules for courses, shared by server and client components. */
import type { CourseListItem } from './content-types';
import { faDigits, isFree, toman } from './fa';

/** "۱۲ ساعت" / "۴۵ دقیقه" for a course's total video time. */
export function videoTime(seconds: number): string {
  if (!seconds) return '';
  if (seconds >= 3600) return `${faDigits(Math.round(seconds / 3600))} ساعت`;
  return `${faDigits(Math.max(1, Math.round(seconds / 60)))} دقیقه`;
}

/** "12:40" or "1:02:05", Latin digits (shown in the mono font, like a player). */
export function clock(seconds: number | null | undefined): string {
  const s = Math.max(0, Math.round(seconds ?? 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`;
}

/** The price lines of a course card: main price, the struck-through old one, and the member deal. */
/**
 * How the price reads. A course still to come with no price yet (0) isn't free: its price is announced later.
 */
export function coursePrice(c: Pick<CourseListItem, 'price' | 'listPrice' | 'memberPrice'> & { comingSoon?: boolean }) {
  if (c.comingSoon && isFree(c.price)) return { free: false, main: 'هزینه متعاقباً اعلام می‌شود', old: null, member: null, memberFree: false, tbd: true };
  const free = isFree(c.price);
  const memberFree = !free && c.memberPrice !== null && isFree(c.memberPrice);
  const memberCheaper = !free && c.memberPrice !== null && !memberFree && BigInt(c.memberPrice) < BigInt(c.price);
  return {
    free,
    main: free ? 'رایگان' : memberFree ? 'رایگان برای اعضا' : toman(c.price),
    old: !free && c.listPrice && BigInt(c.listPrice) > BigInt(c.price) ? toman(c.listPrice) : null,
    member: memberCheaper ? `اعضا: ${toman(c.memberPrice)}` : memberFree ? `غیراعضا: ${toman(c.price)}` : null,
    memberFree,
    tbd: false,
  };
}

/** «ویدیویی» or «حضوری». */
export const deliveryLabel = (c: Pick<CourseListItem, 'delivery'>) => (c.delivery === 'in_person' ? 'حضوری' : 'ویدیویی');

export const courseHref = (slug: string) => `/courses/${encodeURIComponent(slug)}`;
/** A lesson attachment: same-origin, so the sign-in cookie goes with it (there's no link that works for anyone else). */
export const attachmentHref = (id: string) => `/api/me/attachments/${encodeURIComponent(id)}`;
export const learnHref = (slug: string, lesson?: string) => `/courses/${encodeURIComponent(slug)}/learn${lesson ? `?lesson=${lesson}` : ''}`;
