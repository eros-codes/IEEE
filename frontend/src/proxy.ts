import { NextResponse, type NextRequest } from 'next/server';

/**
 * 1. Visitors without a session go straight to /login instead of loading an account page first
 *    (also a course's checkout, player and exam). The readable csrf cookie (30 days, cleared on logout)
 *    is only a hint; the API still checks every request.
 * 2. The bank sends people back to the event or course page with ?payment=success|failed&id=…; those pages are
 *    cached for everyone, so the result is shown on its own page instead (with a link back).
 */
const PRIVATE = /^\/(account(\/|$)|teach(\/|$)|admin(\/|$)|courses\/[^/]+\/(checkout|learn|exam)\/?$)/;
const PAID_PAGE = /^\/(events|courses)\/[^/]+\/?$/;

export function proxy(req: NextRequest) {
  const { pathname, searchParams, search } = req.nextUrl;

  if (PAID_PAGE.test(pathname) && searchParams.has('payment')) {
    const url = req.nextUrl.clone();
    url.pathname = '/payments/result';
    const q = new URLSearchParams();
    for (const k of ['payment', 'id', 'reason']) {
      const v = searchParams.get(k);
      if (v) q.set(k, v.slice(0, 64));
    }
    q.set('back', pathname);
    url.search = `?${q}`;
    return NextResponse.redirect(url);
  }

  const hasSession = req.cookies.has('csrf_token') || req.cookies.has('__Host-csrf_token') || req.cookies.has('__Secure-csrf_token');
  if (PRIVATE.test(pathname) && !hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/account',
    '/account/:path*',
    '/teach',
    '/teach/:path*',
    '/admin',
    '/admin/:path*',
    '/courses/:slug/checkout',
    '/courses/:slug/learn',
    '/courses/:slug/exam',
    // only payment returns, so ordinary event and course views never run this
    { source: '/events/:slug', has: [{ type: 'query', key: 'payment' }] },
    { source: '/courses/:slug', has: [{ type: 'query', key: 'payment' }] },
  ],
};
