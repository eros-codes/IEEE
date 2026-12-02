import { createHmac, timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';

/**
 * Called by the backend's revalidation job after public content changes (never by browsers:
 * nginx sends /api/* to the API, and the backend posts to this server directly on 127.0.0.1:3001).
 *
 * Body: {"tags":["events","posts"]}
 * Header: x-ieee-signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>"> with REVALIDATE_SECRET.
 * Signatures older than 5 minutes (or from more than 1 minute in the future) are refused, so a captured request can't be replayed later.
 */
export const dynamic = 'force-dynamic';

const MAX_AGE_SEC = 300;
const TAG = /^[a-z][a-z0-9_-]{0,63}$/;

function verify(secret: string, header: string | null, body: string): boolean {
  const m = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(header ?? '');
  if (!m) return false;
  const ts = Number(m[1]);
  const now = Math.floor(Date.now() / 1000);
  if (now - ts > MAX_AGE_SEC || ts - now > 60) return false;
  const want = createHmac('sha256', secret).update(`${ts}.${body}`).digest();
  return timingSafeEqual(want, Buffer.from(m[2], 'hex'));
}

export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || secret.length < 32) return Response.json({ ok: false, code: 'not_configured' }, { status: 503 });

  const body = await req.text();
  if (body.length > 4096 || !verify(secret, req.headers.get('x-ieee-signature'), body)) {
    return Response.json({ ok: false, code: 'bad_signature' }, { status: 401 });
  }

  let tags: unknown;
  try {
    tags = (JSON.parse(body) as { tags?: unknown }).tags;
  } catch {
    return Response.json({ ok: false, code: 'bad_json' }, { status: 400 });
  }
  if (!Array.isArray(tags) || tags.length > 50 || !tags.every((t) => typeof t === 'string' && TAG.test(t))) {
    return Response.json({ ok: false, code: 'bad_tags' }, { status: 400 });
  }

  // expire now: the next visitor (usually the editor checking their change) gets the new version, never the old one.
  // Traffic is small, so one blocking rebuild per change costs nothing noticeable.
  for (const t of new Set(tags as string[])) revalidateTag(t, { expire: 0 });
  return Response.json({ ok: true, revalidated: tags });
}
