/** Public address of the site, without a trailing slash (for canonical links, JSON-LD and calendar files). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3001').replace(/\/$/, '');

/** The site's name in titles and link previews. */
export const SITE_NAME = 'IEEE دانشگاه تبریز';

/** The link preview (Telegram, WhatsApp, X…) of a page without a picture of its own: public/og.jpg, 1200×630. */
export const DEFAULT_OG_IMAGE = { url: '/og.jpg', width: 1200, height: 630, alt: 'انجمن علمی و شاخهٔ دانشجویی IEEE دانشگاه تبریز' };

/**
 * A page's openGraph block. A page's openGraph replaces the layout's whole block (Next merges metadata one level
 * deep), so the site name, the locale and a picture are filled in here: the cover when there is one, else the default.
 */
export function og<T extends Record<string, unknown>>(page: T & { cover?: string | null }) {
  const { cover, ...rest } = page;
  return { siteName: SITE_NAME, locale: 'fa_IR', ...rest, images: cover ? [{ url: cover }] : [DEFAULT_OG_IMAGE] };
}
