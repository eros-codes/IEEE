import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RUN } from './env';

/** Stops the API and the site started by global-setup (logs and uploads stay in e2e/.run for a look). */
export default async function globalTeardown() {
  if (process.env.E2E_KEEP_SERVERS === '1') return;
  const file = join(RUN, 'pids.json');
  if (!existsSync(file)) return;
  for (const pid of JSON.parse(readFileSync(file, 'utf8')) as number[]) {
    try {
      process.kill(pid);
    } catch {
      /* already gone */
    }
  }
}
