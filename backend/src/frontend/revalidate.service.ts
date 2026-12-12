import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { AppConfig } from '../config/app-config';
import { JobsService } from '../jobs/jobs.service';

const JOB = 'frontend.revalidate';
const DEBOUNCE_MS = 1500;

/** HMAC-SHA256 over "<unix seconds>.<body>"; the Next route checks it and rejects anything older than 5 minutes. */
export function signRevalidate(secret: string, body: string, ts = Math.floor(Date.now() / 1000)) {
  return `t=${ts},v1=${createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex')}`;
}

/**
 * Tells the Next.js site which cache tags to rebuild after public content changes.
 * Changes are collected for 1.5 s (an admin saving a form often makes several requests) and sent as one
 * background job, retried with backoff while the site is down. Without FRONTEND_REVALIDATE_URL it does nothing;
 * the site's own time-based revalidation still refreshes pages eventually.
 */
@Injectable()
export class RevalidateService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Revalidate');
  private pending = new Set<string>();
  private timer?: NodeJS.Timeout;

  constructor(
    private cfg: AppConfig,
    private jobs: JobsService,
  ) {}

  get enabled() {
    return !!this.cfg.get('FRONTEND_REVALIDATE_URL');
  }

  onModuleInit() {
    this.jobs.handle<{ tags: string[] }>(JOB, (d) => this.send(d.tags));
  }

  /** Queue tags now (debounced) or, with `at`, at that time too. */
  queue(tags: string[], at?: number | null) {
    if (!this.enabled || !tags.length) return;
    for (const t of tags) this.pending.add(t);
    this.timer ??= setTimeout(() => void this.flush(), DEBOUNCE_MS);
    if (at)
      void this.jobs.add(JOB, { tags }, { attempts: 5, delay: Math.max(0, at - Date.now()) + 2_000 }).catch((e) => this.log.error(`schedule failed: ${(e as Error).message}`));
  }

  async flush() {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.pending.size) return;
    const tags = [...this.pending].sort();
    this.pending.clear();
    await this.jobs.add(JOB, { tags }, { attempts: 5 }).catch((e) => this.log.error(`queue failed: ${(e as Error).message}`));
  }

  private async send(tags: string[]) {
    const url = this.cfg.get('FRONTEND_REVALIDATE_URL');
    const secret = this.cfg.get('FRONTEND_REVALIDATE_SECRET');
    if (!url || !secret) return;
    const body = JSON.stringify({ tags });
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ieee-signature': signRevalidate(secret, body) },
      body,
      signal: AbortSignal.timeout(8_000),
    });
    if (!r.ok) throw new Error(`site answered ${r.status}`);
  }

  async onModuleDestroy() {
    await this.flush();
  }
}
