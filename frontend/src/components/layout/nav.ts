/** Main navigation (header, mobile menu). Pages without a route yet are added in later parts. */
export const MAIN_NAV = [
  { href: '/', label: 'خانه' },
  { href: '/events', label: 'رویدادها' },
  { href: '/courses', label: 'دوره‌ها' },
  { href: '/news', label: 'اخبار' },
  { href: '/publications', label: 'نشریه و پادکست' },
  { href: '/elections', label: 'انتخابات' },
  { href: '/about', label: 'دربارهٔ ما' },
] as const;

/** The English pages' menu: the sections that have English pages (courses, the magazine and elections are Persian only). */
export const MAIN_NAV_EN = [
  { href: '/en', label: 'Home' },
  { href: '/en/events', label: 'Events' },
  { href: '/en/news', label: 'News' },
  { href: '/en/achievements', label: 'Achievements' },
  { href: '/en/gallery', label: 'Gallery' },
  { href: '/en/about', label: 'About' },
  { href: '/en/partnership', label: 'Partner with us' },
] as const;

/** The instructor panel (/teach); shown to people who teach. */
export const TEACH_NAV = [
  { href: '/teach', label: 'پیشخوان مدرس', icon: 'home' },
  { href: '/teach/courses', label: 'دوره‌های من', icon: 'book' },
  { href: '/teach/students', label: 'دانشجوها', icon: 'users' },
  { href: '/teach/exam', label: 'سؤال‌های آزمون', icon: 'check' },
  { href: '/teach/earnings', label: 'درآمد و تسویه', icon: 'trophy' },
  { href: '/teach/profile', label: 'پروفایل مدرس', icon: 'user' },
] as const;

/** Account area (sidebar on desktop, tabs on mobile). */
export const ACCOUNT_NAV = [
  { href: '/account', label: 'پیشخوان', icon: 'home' },
  { href: '/account/events', label: 'رویدادهای من', icon: 'ticket' },
  { href: '/account/courses', label: 'دوره‌های من', icon: 'book' },
  { href: '/account/certificates', label: 'گواهی‌ها', icon: 'award' },
  { href: '/account/membership', label: 'عضویت', icon: 'users' },
  { href: '/account/articles', label: 'مقاله‌ها', icon: 'file' },
  { href: '/account/profile', label: 'پروفایل', icon: 'user' },
] as const;

export function isActive(pathname: string, href: string) {
  if (href === '/' || href === '/en' || href === '/account' || href === '/teach') return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Only same-site paths are followed after login (no //evil.com, no javascript:).
 * Browsers drop tabs and newlines inside URLs and read `\` as `/`, so `/<TAB>/evil.com` would become `//evil.com`:
 * control characters and backslashes are refused outright, and the result must resolve to this site.
 */
export function safeNext(next: string | null | undefined, fallback = '/account'): string {
  // eslint-disable-next-line no-control-regex
  if (!next || next.length > 2000 || !next.startsWith('/') || /[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  const base = 'https://next.invalid';
  let url: URL;
  try {
    url = new URL(next, base);
  } catch {
    return fallback;
  }
  if (url.origin !== base) return fallback;
  const path = `${url.pathname}${url.search}${url.hash}`;
  if (/^\/(login|signup)(\/|$|\?)/.test(url.pathname)) return fallback;
  return path;
}
