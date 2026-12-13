import type { Prisma } from '../generated/prisma/client';

/**
 * `details` is a Json column, but only ever written from a `Record<string, unknown>` (AuditService.log and
 * SecurityService.record): reads say so, so the API's response type — and the admin pages checked against it — know it.
 */
export type Details = Record<string, unknown>;
export const withDetails = <T extends { details: Prisma.JsonValue }>(row: T): Omit<T, 'details'> & { details: Details | null } => ({
  ...row,
  details: row.details as Details | null,
});
