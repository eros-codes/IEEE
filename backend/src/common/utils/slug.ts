import { toLatinDigits } from '../validators/iran';

/**
 * URL slug that keeps Persian letters: "جشن روز IEEE ۱۴۰۵" → "جشن-روز-ieee-1405".
 * Arabic ي/ك become Persian ی/ک so the same title always gives the same slug.
 */
export function slugify(text: string, max = 120): string {
  return toLatinDigits(text)
    .normalize('NFKC')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ً-ٰٟ]/g, '') // harakat
    .toLowerCase()
    .replace(/[‌\s_]+/g, '-')
    .replace(/[^a-z0-9؀-ۿ-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, max)
    .replace(/-$/, '');
}

export const SLUG_RE = /^[a-z0-9؀-ۿ]+(?:-[a-z0-9؀-ۿ]+)*$/;

/** First free slug: base, base-2, base-3 … `exists` checks the table. */
export async function uniqueSlug(base: string, exists: (slug: string) => Promise<boolean>, fallback = 'item'): Promise<string> {
  const root = slugify(base) || fallback;
  for (let i = 1; i < 500; i++) {
    const s = i === 1 ? root : `${root}-${i}`;
    if (!(await exists(s))) return s;
  }
  return `${root}-${Date.now()}`;
}
