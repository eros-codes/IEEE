/**
 * The two languages of the public pages: which Persian pages have an English twin under /en, and where the language
 * switch in the header leads. A page whose item has no English text (a news post nobody translated) says so with
 * <AltLang href="…" />, and the switch then leads to the English section instead of to a page that doesn't exist
 * (the override lives in alt-lang.ts, which only client components import).
 */
/** Persian sections that have an English twin at /en/<section>/… (the items inside need English text of their own). */
export const EN_SECTIONS = [
  '/news',
  '/events',
  '/about',
  '/partnership',
  '/achievements',
  '/gallery',
  '/speakers',
  '/certificates',
  '/privacy',
  '/terms',
  '/cookies',
  '/refunds',
] as const;

export const isEnPath = (path: string) => path === '/en' || path.startsWith('/en/');

/** The English twin of a Persian path, or null when there is none (the panels, courses, sign-in…). */
export function toEn(path: string): string | null {
  if (path === '/') return '/en';
  return EN_SECTIONS.some((s) => path === s || path.startsWith(`${s}/`)) ? `/en${path}` : null;
}

/** The Persian twin of an English path: every English page has one. */
export function toFa(path: string): string {
  if (path === '/en') return '/';
  return path.startsWith('/en/') ? path.slice(3) : path;
}

/** Where the switch leads from this page: the page's own override, its twin, or the other language's home page. */
export function switchHref(path: string, override: string | null): string {
  if (override) return override;
  return isEnPath(path) ? toFa(path) : (toEn(path) ?? '/en');
}
