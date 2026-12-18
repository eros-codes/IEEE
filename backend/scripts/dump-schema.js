#!/usr/bin/env node
/**
 * npm run db:schema -w backend → database/schema.sql: the whole current schema (tables, keys, CHECKs, indexes) in one
 * SQL file, for reading or for ERD Studio / DrawSQL. It is made from the migrations themselves, so it is never out of
 * date the way a hand-kept copy was (database/ieee-site-v14.sql stayed at v14 while the schema moved to v35).
 *
 * How: a throwaway database on the server of DATABASE_URL (that login needs CREATEDB, like the local postgres one),
 * every migration applied with scripts/migrate.js, pg_dump --schema-only, the throwaway database dropped.
 * Needs pg_dump on the PATH (Windows: C:\Program Files\PostgreSQL\16\bin), or its folder in PG_BIN.
 * The output is not committed (.gitignore): make it when you need it.
 */
require('dotenv/config');
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const { Client } = require('pg');

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required (backend/.env)');
  process.exit(1);
}
const tmp = `ieee_schema_${process.pid}`;
const tmpUrl = (() => {
  const u = new URL(url);
  u.pathname = `/${tmp}`;
  return u.toString();
})();
const out = join(__dirname, '../../database/schema.sql');
const pgDump = process.env.PG_BIN ? join(process.env.PG_BIN, 'pg_dump') : 'pg_dump';

(async () => {
  const admin = new Client({ connectionString: url });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${tmp}`);
  try {
    const m = spawnSync(process.execPath, [join(__dirname, 'migrate.js'), '--no-generate'], {
      env: { ...process.env, DATABASE_URL: tmpUrl },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    if (m.status !== 0) throw new Error('the migrations failed on the throwaway database');
    const d = spawnSync(pgDump, ['--schema-only', '--no-owner', '--no-acl', '--no-comments', '--exclude-table=_prisma_migrations', '--file', out, tmpUrl], {
      stdio: 'inherit',
    });
    if (d.error) throw new Error(`pg_dump not found: put PostgreSQL's bin folder on the PATH or in PG_BIN (${d.error.message})`);
    if (d.status !== 0) throw new Error('pg_dump failed');
    console.log(`wrote ${out}`);
  } finally {
    await admin.query(`DROP DATABASE IF EXISTS ${tmp} WITH (FORCE)`);
    await admin.end();
  }
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
