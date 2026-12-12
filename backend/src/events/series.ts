import type { Prisma } from '../generated/prisma/client';

type Db = Pick<Prisma.TransactionClient, 'eventSession'>;

/**
 * Series: an event planned in N parts whose later parts may not have a date yet (YOL: five talks, one scheduled).
 * `startsAt`/`endsAt` only cover the sessions that exist, so a series stays open (not over) while fewer parts are
 * scheduled than planned. `seriesOpen` is stored on every save, like `endsAt`, so lists can filter on it.
 */

/** Sessions that count as parts of a series: everything except breaks. */
export const isPart = (s: { sessionType?: string | null }) => (s.sessionType ?? 'session') !== 'break';

/** The stored flag for a set of sessions. */
export const seriesOpenFor = (planned: number | null | undefined, sessions: { sessionType?: string | null }[]) => planned != null && sessions.filter(isPart).length < planned;

/** Over = after its last session, and not a series still waiting for parts. */
export const isOver = (e: { endsAt: Date; seriesOpen: boolean }, now = new Date()) => e.endsAt <= now && !e.seriesOpen;

/** Same rule as `isOver`, as a Prisma filter. */
export const notOverWhere = (now = new Date()): Prisma.EventWhereInput => ({ OR: [{ endsAt: { gt: now } }, { seriesOpen: true }] });
export const overWhere = (now = new Date()): Prisma.EventWhereInput => ({ endsAt: { lte: now }, seriesOpen: false });

/**
 * Per event: parts already held, and when the next part starts (the one running now counts; null = no date yet, or
 * nothing left). Breaks don't count. An event stored without sessions (older data) falls back to its own start/end.
 */
export async function partsOf(db: Db, events: { id: bigint; startsAt: Date; endsAt: Date }[], now = new Date()) {
  const ids = events.map((e) => e.id);
  const rows = ids.length
    ? await db.eventSession.findMany({
        where: { eventId: { in: ids }, sessionType: { not: 'break' } },
        select: { eventId: true, startsAt: true, endsAt: true },
        orderBy: { startsAt: 'asc' },
      })
    : [];
  const out = new Map<bigint, { partsHeld: number; nextSessionAt: Date | null }>(ids.map((id) => [id, { partsHeld: 0, nextSessionAt: null }]));
  const seen = new Set<bigint>();
  for (const s of rows) {
    seen.add(s.eventId);
    const o = out.get(s.eventId)!;
    if (s.endsAt <= now) o.partsHeld++;
    else o.nextSessionAt ??= s.startsAt;
  }
  for (const e of events) if (!seen.has(e.id) && e.endsAt > now) out.get(e.id)!.nextSessionAt = e.startsAt;
  return out;
}
