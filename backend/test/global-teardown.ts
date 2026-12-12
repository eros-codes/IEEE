import { Client } from 'pg';

/** Drops the per-file copies made by isolate.ts (the template itself stays, for looking at after a run). */
export default async function () {
  await import('./env');
  const url = new URL((process.env.TEST_SUPER_URL || process.env.DATABASE_URL!).replace('postgresql://', 'http://'));
  const template = url.pathname.slice(1);
  const c = new Client({
    host: url.searchParams.get('host') ?? url.hostname,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username) || 'postgres',
    password: decodeURIComponent(url.password) || undefined,
    database: 'postgres',
  });
  await c.connect();
  const { rows } = await c.query<{ datname: string }>(`SELECT datname FROM pg_database WHERE datname LIKE $1`, [`${template}\\_f%`]);
  for (const r of rows) await c.query(`DROP DATABASE IF EXISTS "${r.datname}" WITH (FORCE)`);
  await c.end();
}
