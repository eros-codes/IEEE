import { PrismaPg } from '@prisma/adapter-pg';

/**
 * The Postgres driver for Prisma, with the session time zone pinned to UTC. Prisma's pg adapter sends and reads
 * timestamps as UTC wall-clock text without an offset, so on a server whose time zone is Asia/Tehran (the default
 * of a Postgres installed on an Iranian Windows machine) every saved time would move 3½ hours and DB-side now()
 * defaults wouldn't match. Pinning the session to UTC keeps every timestamptz exact whatever the server's setting.
 */
export const pgAdapter = (connectionString: string) => new PrismaPg({ connectionString, options: '-c TimeZone=UTC' });
