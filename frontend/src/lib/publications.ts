import { faDigits, isoToJalali } from './fa';

export const pubHref = (pub: string) => `/publications/${encodeURIComponent(pub)}`;
export const itemHref = (pub: string, slug: string) => `/publications/${encodeURIComponent(pub)}/${encodeURIComponent(slug)}`;
/** Counts the download on the API, which then redirects to the PDF. */
export const downloadHref = (slug: string) => `/api/issues/${encodeURIComponent(slug)}/download`;

const SEASONS = ['بهار', 'تابستان', 'پاییز', 'زمستان'];
/** "پاییز ۱۴۰۵" */
export function season(iso: string | null | undefined): string {
  const j = isoToJalali(iso);
  return j ? `${SEASONS[Math.floor((j.m - 1) / 3)]} ${faDigits(j.y)}` : '';
}

/** "۴۶ دقیقه" */
export const minutes = (sec: number | null | undefined) => (sec ? `${faDigits(Math.max(1, Math.round(sec / 60)))} دقیقه` : '');

/** "46:10" for an episode row (Latin digits, as on the player). */
export function clockOf(sec: number | null | undefined): string {
  if (!sec) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
