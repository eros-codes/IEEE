/**
 * Every test file gets its own database: a copy of the one global-setup migrated and seeded (a template). Files
 * can't see each other's data, so the order they run in doesn't matter and a failing file can't break the next one.
 * TEST_ISOLATE=0 runs every file on the shared database instead (e.g. to look at the data after a run).
 * The copies are dropped by global-teardown.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

if (process.env.TEST_ISOLATE !== '0') {
  const appUrl = new URL(process.env.DATABASE_URL!);
  const template = appUrl.pathname.slice(1);
  const name = `${template}_f${randomBytes(4).toString('hex')}`;
  const superUrl = process.env.TEST_SUPER_URL || process.env.DATABASE_URL!;
  execFileSync(process.execPath, [join(__dirname, 'clone-db.js'), superUrl, template, name], { stdio: 'inherit' });
  appUrl.pathname = `/${name}`;
  process.env.DATABASE_URL = appUrl.toString();
}
