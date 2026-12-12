/**
 * Deletes uploaded files nothing refers to any more (replaced covers, pictures of deleted posts…). The server does
 * this every hour by itself; run it by hand to see what would go, or to remove a replaced picture right away.
 *
 *   npm run files:gc -w backend -- --dry-run   list, delete nothing
 *   npm run files:gc -w backend                delete unused files older than 24 hours
 *   npm run files:gc -w backend -- --now       also unused files uploaded in the last 24 hours (only when nobody is
 *                                              in the middle of editing: an upload whose form isn't saved yet goes too)
 */
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { FileGc } from '../src/storage/file-gc.service';

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const now = process.argv.includes('--now');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const r = await app.get(FileGc).sweep({ dryRun, graceMs: now ? 0 : undefined });
    for (const k of r.orphans) console.log(`${dryRun ? 'would delete' : 'deleted'}  ${k}`);
    console.log(`${r.checked} file(s) checked, ${r.orphans.length} ${dryRun ? 'would be deleted' : 'deleted'}.`);
  } finally {
    await app.close();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
