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

/** The English landing's menu: /en itself, then the (Persian) sections of the site. */
export const MAIN_NAV_EN = [
  { href: '/en', label: 'Home' },
  { href: '/events', label: 'Events' },
  { href: '/courses', label: 'Courses' },
  { href: '/news', label: 'News' },
  { href: '/publications', label: 'Magazine & podcast' },
  { href: '/elections', label: 'Elections' },
  { href: '/about', label: 'About' },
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
  { href: '/account/profile', label: 'پروفایل', icon: 'user' },
] as const;

export function isActive(pathname: string, href: string) {
  if (href === '/' || href === '/en' || href === '/account' || href === '/teach') return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Only same-site paths are followed after login (no //evil.com, no javascript:). */
export function safeNext(next: string | null | undefined, fallback = '/account'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  if (next.startsWith('/login') || next.startsWith('/signup')) return fallback;
  return next;
}
