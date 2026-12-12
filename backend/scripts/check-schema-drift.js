#!/usr/bin/env node
/**
 * Fails when prisma/schema.prisma and the SQL migrations describe different databases.
 * Run it against a database the migrations were just applied to (CI does this after the tests create ieee_test):
 *
 *   DATABASE_URL=postgresql://…/ieee_test npm run db:drift -w backend
 *
 * Exit 0 = identical; exit 2 = drift (the SQL that would turn the database into the schema is printed).
 */
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required (a database with all migrations applied)');
  process.exit(1);
}
// prisma's own entry point through node: works the same on Windows (no .cmd shims) and in a hoisted monorepo
const r = spawnSync(
  process.execPath,
  [require.resolve('prisma/build/index.js'), 'migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma/schema.prisma', '--script', '--exit-code'],
  {
    cwd: join(__dirname, '..'),
    encoding: 'utf8',
  },
);
if (r.status === 0) {
  console.log('schema.prisma and the migrations match.');
  process.exit(0);
}
console.error(r.stdout || '', r.stderr || '');
console.error(r.status === 2 ? '\nDrift: schema.prisma differs from the migrations. Add a migration or fix the schema.' : '\nprisma migrate diff failed.');
process.exit(r.status === 2 ? 2 : 1);
