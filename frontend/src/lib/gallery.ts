import { faDigits } from './fa';

/**
 * What an album holds: «۱۲ عکس، ۲ ویدیو», only the kinds it has. (Not «·»: beside Persian digits it reads as a zero.)
 */
export function mediaCount(a: { photoCount: number; videoCount?: number }): string {
  const parts = [a.photoCount ? `${faDigits(a.photoCount)} عکس` : '', a.videoCount ? `${faDigits(a.videoCount)} ویدیو` : ''].filter(Boolean);
  return parts.join('، ') || 'خالی';
}

/** The same, counted from an album's items. */
export const countItems = (items: { mediaType: string }[]) => ({
  photoCount: items.filter((p) => p.mediaType === 'photo').length,
  videoCount: items.filter((p) => p.mediaType !== 'photo').length,
});
