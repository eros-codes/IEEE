import { Prisma } from '../generated/prisma/client';

type Db = Pick<Prisma.TransactionClient, 'eventRegistration'>;

/** Taken seats per event: confirmed + payment holds that haven't expired. */
export async function occupied(db: Db, eventIds: bigint[]) {
  if (!eventIds.length) return new Map<bigint, number>();
  const now = new Date();
  const rows = await db.eventRegistration.groupBy({
    by: ['eventId'],
    where: { eventId: { in: eventIds }, OR: [{ status: 'confirmed' }, { status: 'pending_payment', holdExpiresAt: { gt: now } }] },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.eventId, r._count._all]));
}
