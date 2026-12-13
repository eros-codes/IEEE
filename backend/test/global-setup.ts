import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';

/**
 * Fresh test database: drop, create, apply every migration in order, then seed. It is the template each test file
 * copies its own database from (isolate.ts); earlier copies left by an interrupted run are dropped here.
 * TEST_DB_HARDEN=1 also applies database/security/db-hardening.sql, and the tests then run as the restricted
 * ieee_app role (TEST_DATABASE_URL=postgresql://ieee_app:…), proving the app works with least privilege.
 * TEST_SUPER_URL is the superuser connection used for dropping/creating/migrating (default: DATABASE_URL).
 */
export default async function () {
  await import('./env'); // loads test env vars when the setup runs, not when the file is imported
  const appUrl = process.env.DATABASE_URL!;
  if (process.env.TEST_SUPER_URL) process.env.DATABASE_URL = process.env.TEST_SUPER_URL;
  const url = new URL(process.env.DATABASE_URL!.replace('postgresql://', 'http://'));
  const dbName = url.pathname.slice(1);
  const host = url.searchParams.get('host') ?? url.hostname;
  const admin = new Client({ host, port: Number(url.port || 5432), user: url.username || 'postgres', password: url.password || undefined, database: 'postgres' });
  await admin.connect();
  const { rows: stale } = await admin.query<{ datname: string }>(`SELECT datname FROM pg_database WHERE datname LIKE $1`, [`${dbName}\\_f%`]);
  for (const r of stale) await admin.query(`DROP DATABASE IF EXISTS "${r.datname}" WITH (FORCE)`);
  await admin.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${dbName}"`);
  await admin.end();
  const db = new Client({ host, port: Number(url.port || 5432), user: url.username || 'postgres', password: url.password || undefined, database: dbName });
  await db.connect();
  for (const m of readdirSync(join(__dirname, '../prisma/migrations'))
    .filter((d) => /^\d+_/.test(d))
    .sort()) {
    // by name as text, like `prisma migrate deploy` (the names are zero-padded)
    await db.query(readFileSync(join(__dirname, '../prisma/migrations', m, 'migration.sql'), 'utf8'));
  }
  await db.end();
  if (process.env.TEST_DB_HARDEN === '1') {
    const pw = new URL(appUrl.replace('postgresql://', 'http://')).password;
    execFileSync(
      'psql',
      [
        '-h',
        host,
        '-p',
        String(url.port || 5432),
        '-U',
        url.username || 'postgres',
        '-d',
        'postgres',
        '-q',
        '-v',
        `db=${dbName}`,
        '-v',
        `owner_pw=${pw}-owner`,
        '-v',
        `app_pw=${pw}`,
        '-f',
        join(__dirname, '../../database/security/db-hardening.sql'),
      ],
      // psql reads the superuser's password from PGPASSWORD (it isn't on the command line, where `ps` would show it)
      { stdio: 'inherit', env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) || process.env.PGPASSWORD } },
    );
  }
  // node + ts-node's own script, not `npx`: on Windows npx is npx.cmd, which execFileSync can't start without a shell
  execFileSync(process.execPath, [require.resolve('ts-node/dist/bin.js'), 'prisma/seed.ts'], {
    cwd: join(__dirname, '..'),
    env: { ...process.env, SEED_SUPER_ADMIN_PHONE: '09140000000', SEED_SUPER_ADMIN_EMAIL: 'root@test.local' },
    stdio: 'ignore',
  });
}
