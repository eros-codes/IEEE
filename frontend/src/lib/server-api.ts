import 'server-only';

/**
 * Server-side reads for Server Components (public content only — never personal data).
 * Each call names the cache tags the backend's revalidation job sends (see backend/src/frontend/revalidate.rules.ts),
 * so publishing in the admin panel refreshes exactly the pages that use that content.
 */
const API = (process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3000/api').replace(/\/$/, '');

/** Backend tag names (keep in sync with TAG_RULES). */
export type ContentTag =
  | 'posts' | 'events' | 'speakers' | 'courses' | 'publications' | 'podcasts'
  | 'gallery' | 'achievements' | 'team' | 'sponsors' | 'site' | 'elections';

export class ContentError extends Error {
  constructor(public status: number, path: string) {
    super(`API ${status} for ${path}`);
  }
}

interface Options {
  tags: ContentTag[];
  /** Safety net in seconds if a revalidation message is ever lost (default: 1 hour). 0 = never cached. */
  revalidate?: number;
}

export async function getContent<T>(path: string, { tags, revalidate = 3600 }: Options): Promise<T> {
  const res = await fetch(`${API}${path}`, revalidate === 0 ? { headers: { Accept: 'application/json' }, cache: 'no-store' } : { headers: { Accept: 'application/json' }, next: { tags, revalidate } });
  if (!res.ok) throw new ContentError(res.status, path);
  return (await res.json()) as T;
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
