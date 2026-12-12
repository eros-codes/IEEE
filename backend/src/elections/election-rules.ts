import { randomInt } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';

export type Election = Prisma.ElectionGetPayload<object>;
export type Phase = 'draft' | 'upcoming' | 'candidacy' | 'voting' | 'closed' | 'published';

/** Where an election is now, from its times (the status column only says draft / published). */
export function phase(e: Election, now = new Date()): Phase {
  if (e.status === 'draft') return 'draft';
  if (e.resultsPublishedAt) return 'published';
  if (now >= e.votingEndsAt) return 'closed';
  if (now >= e.votingStartsAt) return 'voting';
  if (e.candidacyOpensAt && now >= e.candidacyOpensAt && (!e.candidacyClosesAt || now < e.candidacyClosesAt)) return 'candidacy';
  return 'upcoming';
}

/** The value kept in the status column for a phase (the column has no 'upcoming'). */
export const stored = (p: Phase) => (p === 'upcoming' ? 'candidacy' : p);

/** Once voting has started the ballot and the rules are frozen. */
export const frozen = (p: Phase) => p === 'voting' || p === 'closed' || p === 'published';

/** Fisher–Yates with a CSPRNG: votes are inserted in an order that says nothing about the ballot. */
export function shuffle<T>(a: readonly T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/**
 * Is there a tie at the last seat? rows must be sorted by votes, highest first.
 * True when more candidates share the last seat's vote count than there are seats left for them.
 */
export function tieAtLastSeat(rows: readonly { votes: number }[], seats: number) {
  const cut = rows[seats - 1]?.votes;
  if (cut === undefined) return false;
  return rows.filter((r) => r.votes === cut).length > rows.slice(0, seats).filter((r) => r.votes === cut).length;
}
