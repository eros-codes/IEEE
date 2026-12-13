#!/usr/bin/env node
/**
 * npm run db:migrate: apply the migrations that aren't applied yet, then regenerate the Prisma client.
 *
 * Prisma applies migration folders in the order of their names as text, so the numbers are zero-padded
 * (00_init … 09_event_series, 10_…). Until v20 they weren't: "10_event_archive" sorted before "2_content_rules",
 * and a fresh install ran them out of order. A database set up before the rename has the old names in
 * _prisma_migrations; step 1 gives those rows the new names (same files, same checksums), so Prisma recognises them
 * as applied. It changes nothing on a database that has the new names already, and nothing on an empty one.
 *
 * Always migrate with this script, not with a bare `prisma migrate deploy`.
 * --no-generate: skip `prisma generate` (the Docker image, where the client is already compiled into dist/).
 */
require('dotenv/config');
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const { Client } = require('pg');

const prisma = (...args) => {
  // prisma's own entry point through node: works the same on Windows (no .cmd shims) and in a hoisted monorepo
  const r = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), ...args], { cwd: join(__dirname, '..'), stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

(async () => {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is required (backend/.env or the environment)');
    process.exit(1);
  }
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query(`SELECT to_regclass('_prisma_migrations') IS NOT NULL AS ok`);
    if (rows[0].ok) {
      const r = await db.query(`UPDATE _prisma_migrations SET migration_name = '0' || migration_name WHERE migration_name ~ '^[0-9]_'`);
      if (r.rowCount) console.log(`renamed ${r.rowCount} applied migrations to their zero-padded names`);
    }
  } finally {
    await db.end();
  }
  prisma('migrate', 'deploy');
  if (!process.argv.includes('--no-generate')) prisma('generate');
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
