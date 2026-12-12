import { Client, types } from 'pg';
import { DATABASE_URL } from './env';

// dates and timestamps come back as the text postgres sends (like psql), not as JS Dates in the local time zone
for (const oid of [1082, 1114, 1184]) types.setTypeParser(oid, (v: string) => v);

/** Connection settings from a postgresql:// URL (a ?host=/socket/dir parameter is supported). */
export function pgConfig(url = DATABASE_URL, database?: string) {
  const u = new URL(url.replace(/^postgres(ql)?:\/\//, 'http://'));
  return {
    host: u.searchParams.get('host') ?? u.hostname,
    port: Number(u.port || 5432),
    user: decodeURIComponent(u.username || 'postgres'),
    password: u.password ? decodeURIComponent(u.password) : undefined,
    database: database ?? u.pathname.slice(1),
  };
}

let client: Client | null = null;
async function db() {
  if (!client) {
    client = new Client(pgConfig());
    await client.connect();
  }
  return client;
}

/**
 * Runs SQL against the test database and returns the rows the way psql -At would print them:
 * one string per row, columns joined with |, null as '', booleans as t/f. One row of one column → that value.
 */
export async function sql(query: string, params: unknown[] = []): Promise<string> {
  const res = await (await db()).query({ text: query, values: params, rowMode: 'array' });
  const last = Array.isArray(res) ? res[res.length - 1] : res;
  return (last.rows ?? [])
    .map((r: unknown[]) =>
      r
        .map((v) => (v === null ? '' : v === true ? 't' : v === false ? 'f' : v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v)))
        .join('|'),
    )
    .join('\n');
}

/** Runs several statements (a fixture file); no result. */
export async function exec(script: string) {
  await (await db()).query(script);
}

export async function closeDb() {
  await client?.end();
  client = null;
}

/** id of the user with this phone (tests refer to people by phone, ids differ between databases). */
export const userId = (phone: string) => sql('select id from users where phone=$1', [phone]);
export const eventId = (slug: string) => sql('select id from events where slug=$1', [slug]);
export const courseId = (slug: string) => sql('select id from courses where slug=$1', [slug]);

/**
 * Waits (up to 8 s) until the query returns `expected`. Used right after a UI action: the toast can show before
 * a second request of the same kind lands, so reading the database once could race it.
 */
export async function expectSql(query: string, expected: string, message?: string) {
  const { expect } = await import('@playwright/test');
  await expect.poll(() => sql(query), { timeout: 8_000, message }).toBe(expected);
}
