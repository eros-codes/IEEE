import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** KEY=value pairs of backend/.env (no expansion; quotes stripped). */
export function readDotEnv(file = join(__dirname, '..', '.env')): Record<string, string> {
  if (!existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trimStart().startsWith('#')) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

/** The same login and server as `url`, another database: postgresql://u:p@h:5432/ieee?x → …/<name>?x */
export function withDatabase(url: string, name: string) {
  return url.replace(/^(postgres(?:ql)?:\/\/[^/?]+)(?:\/[^?]*)?/, `$1/${name}`);
}

/**
 * The database a test run may drop and recreate: the environment variable, else the same key in backend/.env,
 * else DATABASE_URL of backend/.env with the database `fallbackName`.
 */
export function testDatabaseUrl(key: 'TEST_DATABASE_URL' | 'E2E_DATABASE_URL', fallbackName: string, last: string) {
  const file = readDotEnv();
  const url = process.env[key] || file[key] || (file.DATABASE_URL ? withDatabase(file.DATABASE_URL, fallbackName) : last);
  const db = new URL(url.replace(/^postgres(ql)?:\/\//, 'http://')).pathname.slice(1);
  if (!/test|e2e/i.test(db)) throw new Error(`${key}: the database name must contain "test" or "e2e" (got "${db}"): the tests drop it on every run`);
  return url;
}
