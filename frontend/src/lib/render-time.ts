import 'server-only';

/**
 * "Now" for a Server Component. A server render happens once per request (or once per ISR revalidation), so reading
 * the clock there is stable for that HTML; it is never re-run on the client. Client components use useNow() instead.
 */
export function renderTime(): number {
  return Date.now();
}
