import 'server-only';
import { createHash } from 'node:crypto';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { connection } from 'next/server';

/**
 * Server-side reads for Server Components (public content only — never personal data).
 * Each call names the cache tags the backend's revalidation job sends (see backend/src/frontend/revalidate.rules.ts),
 * so publishing in the admin panel refreshes exactly the pages that use that content.
 */
const API = (process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3000/api').replace(/\/$/, '');

/** Backend tag names (keep in sync with TAG_RULES). */
export type ContentTag =
  'posts' | 'events' | 'speakers' | 'courses' | 'publications' | 'podcasts' | 'gallery' | 'achievements' | 'team' | 'sponsors' | 'site' | 'elections' | 'faqs';

export class ContentError extends Error {
  constructor(
    public status: number,
    path: string,
  ) {
    super(`API ${status} for ${path}`);
  }
}

interface Options {
  tags: ContentTag[];
  /** Safety net in seconds if a revalidation message is ever lost (default: 1 hour). 0 = never cached. */
  revalidate?: number;
}

/**
 * This server talks to the API directly (API_INTERNAL_URL, plain HTTP on the same machine or the internal network),
 * not through nginx. The visitor's connection was HTTPS, and the API forces HTTPS in production: it must hear that
 * from this hop the way it hears it from nginx. The API only believes X-Forwarded-Proto from an address in its
 * TRUST_PROXY (loopback by default; the web container's network in Docker), so nobody else can claim it.
 */
const HEADERS: Record<string, string> = { Accept: 'application/json', 'X-Forwarded-Proto': 'https', ...siteKeyHeader(process.env.REVALIDATE_SECRET) };

/**
 * All of this server's requests reach the API from one address. Without this header they'd share one per-IP
 * request budget, and a burst of uncached pages (or ?q=<random> on the search pages) would turn every visitor's
 * page into an error. The API recognises sha256("ssr:" + the shared revalidate secret) and doesn't count these
 * per IP (backend/src/frontend/site-key.ts); the secret itself never leaves this server.
 */
export function siteKeyHeader(secret: string | undefined): Record<string, string> {
  return secret ? { 'X-Site-Key': createHash('sha256').update(`ssr:${secret}`).digest('hex') } : {};
}

/**
 * A read that isn't cached (revalidate 0, e.g. a certificate check) is made for one visitor: it goes to the API as
 * that visitor (the address nginx put in X-Real-IP), without the site key, so the API's per-IP limit applies to them
 * and the page can't be used to look up codes without limit.
 */
async function visitorHeaders(): Promise<Record<string, string>> {
  const { headers } = await import('next/headers');
  const h = await headers();
  const ip = h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim();
  const { 'X-Site-Key': _key, ...rest } = HEADERS;
  return ip && /^[0-9a-f.:]{3,45}$/i.test(ip) ? { ...rest, 'X-Forwarded-For': ip } : rest;
}

export async function getContent<T>(path: string, { tags, revalidate = 3600 }: Options): Promise<T> {
  const res = await fetch(`${API}${path}`, revalidate === 0 ? { headers: await visitorHeaders(), cache: 'no-store' } : { headers: HEADERS, next: { tags, revalidate } });
  if (!res.ok) throw new ContentError(res.status, path);
  // NestJS answers a handler's `null` (e.g. /banners/current with no live banner) with an empty body, not "null"
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** Same, but a 404 becomes null (for notFound() in detail pages). */
export async function findContent<T>(path: string, opts: Options): Promise<T | null> {
  try {
    return await getContent<T>(path, opts);
  } catch (e) {
    if (e instanceof ContentError && e.status === 404) return null;
    throw e;
  }
}

/**
 * The API failed (unreachable, 5xx) while rendering a public page. Never turn that into an empty page: an ISR page
 * rendered empty would be cached and served to everyone until its next revalidation.
 *  - while building (the API is often not running then): this route is rendered per request instead of baked in;
 *    its fetches still go through the data cache, so it stays cheap;
 *  - at runtime: rethrow. A revalidation that throws keeps serving the last good page; a first render shows the
 *    error page with a retry button.
 */
export async function apiDown(e: unknown, path: string): Promise<never> {
  console.error(`[content] ${path}: ${(e as Error)?.message ?? e}`);
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) await connection();
  throw e;
}
