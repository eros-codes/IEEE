/** Public address of the site, without a trailing slash (for canonical links, JSON-LD and calendar files). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3001').replace(/\/$/, '');
