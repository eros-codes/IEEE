import type { Request } from 'express';

/**
 * The request path as the router sees it, for security decisions: no query, percent-decoded, lower-case,
 * repeated slashes collapsed. Express matches routes case-insensitively, so `/api/ADMIN/users` reaches the same
 * handler as `/api/admin/users`; checks done on the raw string would miss it.
 */
export function routePath(req: Pick<Request, 'originalUrl' | 'url'>): string {
  let p = (req.originalUrl ?? req.url ?? '').split('?')[0];
  try {
    p = decodeURIComponent(p);
  } catch {
    // malformed escape: keep the raw form (the router will refuse it anyway)
  }
  return p
    .replace(/\\/g, '/')
    .replace(/\/{2,}/g, '/')
    .toLowerCase();
}

export const isAdminPath = (req: Pick<Request, 'originalUrl' | 'url'>) => /^\/api\/admin(\/|$)/.test(routePath(req));
