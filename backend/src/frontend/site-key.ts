import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

/**
 * The site's own server (Next.js rendering public pages) calls the API directly, so all of its requests come from
 * one address: with the per-IP limit, a burst of uncached pages (or someone sending ?q=<random> to the search
 * pages) used up that one budget and every visitor got an error page. Those requests carry
 * X-Site-Key = sha256("ssr:" + the revalidate secret both sides already share) and aren't counted per IP; the
 * visitors themselves are still limited where they reach the API through nginx. The key opens nothing else, and it
 * only counts on reads (GET/HEAD): sign-in, codes and every write stay limited per IP even with it (app.module.ts).
 */
export const SITE_KEY_HEADER = 'x-site-key';

export function siteKey(secret: string): string {
  return createHash('sha256').update(`ssr:${secret}`).digest('hex');
}

export function isSiteServer(req: Pick<Request, 'headers'>, secret: string | undefined): boolean {
  const got = req.headers[SITE_KEY_HEADER];
  if (!secret || typeof got !== 'string' || got.length !== 64) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(siteKey(secret)));
}
