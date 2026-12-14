import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from './storage.service';

/**
 * Public uploads (covers, pictures inside posts, logos, team photos, magazine PDFs, podcast audio, gallery clips,
 * lesson attachments) are referenced only by URL, in whatever column holds them. When a picture is replaced or its post deleted, nothing points at
 * the old file any more, but it stays online at its address. The sweep deletes such orphans.
 *
 * "Referenced" is decided from the whole database: every text column of every table is searched for storage keys,
 * so a column added later is covered without a list to keep up to date (only logs are skipped: an audit entry
 * that mentions an old cover must not keep it alive). A file younger than the grace period is kept even when
 * nothing uses it yet: it may be an upload whose form hasn't been saved.
 * Gallery photos and avatars are not swept: their services delete their files themselves.
 */
// clips and lesson attachments too: an upload whose form was abandoned would otherwise stay online for good
export const SWEPT_FOLDERS = ['images', 'pdf', 'audio', 'clips', 'attachments'] as const;
const SKIP_TABLES = new Set(['audit_logs', 'security_events', '_prisma_migrations']);
/** a key as StorageService.newKey makes it, in a swept folder: images/2026/12/AbCdEfGhIjKlMnOp.webp */
const KEY_RE = new RegExp(`(?:${SWEPT_FOLDERS.join('|')})/\\d{4}/\\d{2}/[A-Za-z0-9_-]{16}\\.[a-z0-9]{2,4}`, 'g');
const KEY_SQL = `(${SWEPT_FOLDERS.join('|')})/[0-9]{4}/[0-9]{2}/`;
export const GRACE_MS = 24 * 3600_000;
const EVERY_MS = 3600_000;

@Injectable()
export class FileGc implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('FileGc');
  private timer?: NodeJS.Timeout;

  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
    private cfg: AppConfig,
  ) {}

  onModuleInit() {
    // like the other periodic work, only on the process that works the queue (one per deployment)
    if (this.cfg.get('NODE_ENV') !== 'test' && this.cfg.get('QUEUE_WORKER'))
      this.timer = setInterval(() => void this.sweep().catch((e: Error) => this.log.warn(`sweep failed: ${e.message}`)), EVERY_MS).unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Storage keys (in the swept folders) mentioned anywhere in the database. */
  async referenced(): Promise<Set<string>> {
    const cols = await this.prisma.$queryRaw<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = current_schema() AND data_type IN ('text', 'character varying', 'json', 'jsonb')`;
    const byTable = new Map<string, string[]>();
    for (const c of cols) if (!SKIP_TABLES.has(c.table_name)) byTable.set(c.table_name, [...(byTable.get(c.table_name) ?? []), c.column_name]);
    const keys = new Set<string>();
    for (const [table, columns] of byTable) {
      const q = (n: string) => `"${n.replace(/"/g, '""')}"`;
      const cells = columns.map((c) => `${q(c)}::text`);
      const where = cells.map((c) => `${c} ~ '${KEY_SQL}'`).join(' OR ');
      const rows = await this.prisma.$queryRawUnsafe<Record<string, string | null>[]>(`SELECT ${cells.map((c, i) => `${c} AS c${i}`).join(', ')} FROM ${q(table)} WHERE ${where}`);
      for (const r of rows) for (const v of Object.values(r)) if (v) for (const m of v.matchAll(KEY_RE)) keys.add(m[0]);
    }
    return keys;
  }

  /** Deletes the files nothing refers to and that are older than graceMs. dryRun lists them without deleting. */
  async sweep(opts: { graceMs?: number; dryRun?: boolean } = {}) {
    const graceMs = opts.graceMs ?? GRACE_MS;
    const used = await this.referenced();
    const cutoff = Date.now() - graceMs;
    const orphans: string[] = [];
    let checked = 0;
    for (const folder of SWEPT_FOLDERS) {
      for await (const f of this.storage.list(folder)) {
        checked++;
        if (!used.has(f.key) && f.modified.getTime() <= cutoff) orphans.push(f.key);
      }
    }
    if (!opts.dryRun) for (const key of orphans) await this.storage.remove(key);
    if (orphans.length) this.log.log(`${opts.dryRun ? 'would delete' : 'deleted'} ${orphans.length} unused file(s) of ${checked}`);
    return { checked, orphans };
  }
}
