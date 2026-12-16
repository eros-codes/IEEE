import type { Prisma } from '../generated/prisma/client';

/**
 * Pre-selling a course announced as «به‌زودی» (an admin's choice per course, with the day it's promised for).
 * Buyers can't watch before it's published, may ask for a full refund until then, and the instructors' shares of
 * these sales are held: they get this date instead of a real one, and on publishing the usual refund window
 * (EARNINGS_HOLD_DAYS) starts.
 */
export const HELD_UNTIL_PUBLISHED = new Date('9999-12-31T00:00:00Z');

/** Not published yet, so still to come. */
export const BEFORE_PUBLISHING = ['draft', 'in_review', 'changes_requested'];

/** A course that can be bought before it's published. */
export const PRESELLING = {
  presale: true,
  announcedAt: { not: null },
  delivery: 'video',
  status: { in: BEFORE_PUBLISHING },
} satisfies Prisma.CourseWhereInput;
