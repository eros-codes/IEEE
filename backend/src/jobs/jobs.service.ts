import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Job, Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { AppConfig } from '../config/app-config';

export type JobHandler<T> = (data: T, attempt: number) => Promise<void>;
export interface JobOptions {
  attempts?: number;
  /** run no sooner than this many ms from now */
  delay?: number;
}
const QUEUE = 'ieee-jobs';

/**
 * Background jobs. With REDIS_URL: a BullMQ queue (survives restarts, retries with backoff), and this process also
 * works the queue unless QUEUE_WORKER=false. Without REDIS_URL: jobs run in this process right after the request
 * (fine for development; lost if the process dies mid-job).
 * Handlers register by name in onModuleInit: `jobs.handle('gallery.process', (data) => …)`.
 */
@Injectable()
export class JobsService implements OnModuleDestroy {
  private readonly log = new Logger('Jobs');
  private readonly handlers = new Map<string, JobHandler<unknown>>();
  private queue?: Queue;
  private worker?: Worker;
  private conn?: IORedis;
  private workerConn?: IORedis;
  private inflight = new Set<Promise<void>>();

  constructor(private cfg: AppConfig) {
    const url = cfg.get('REDIS_URL');
    if (!url) return;
    this.conn = new IORedis(url, { maxRetriesPerRequest: null });
    this.queue = new Queue(QUEUE, { connection: this.conn, defaultJobOptions: { removeOnComplete: 1000, removeOnFail: 5000 } });
    if (cfg.get('QUEUE_WORKER')) {
      this.workerConn = this.conn.duplicate();
      this.worker = new Worker(QUEUE, (job: Job) => this.run(job.name, job.data, job.attemptsMade + 1), { connection: this.workerConn, concurrency: 2 });
      this.worker.on('failed', (job, err) => this.log.warn(`${job?.name} #${job?.id} failed (attempt ${job?.attemptsMade}): ${err.message}`));
    }
  }

  get mode() {
    return this.queue ? 'redis' : 'inline';
  }

  /** Redis answers (readiness check); true in inline mode, where there is no Redis to need. */
  async ping(timeoutMs = 2000): Promise<boolean> {
    if (!this.conn) return true;
    const conn = this.conn;
    return Promise.race([conn.ping().then((r) => r === 'PONG'), new Promise<boolean>((r) => setTimeout(() => r(false), timeoutMs).unref())]).catch(() => false);
  }

  handle<T>(name: string, fn: JobHandler<T>) {
    this.handlers.set(name, fn as JobHandler<unknown>); // the payload's shape is the job name's contract
  }

  async add<T extends object>(name: string, data: T, opts: JobOptions = {}) {
    const attempts = opts.attempts ?? 3;
    if (this.queue) {
      await this.queue.add(name, data, { attempts, backoff: { type: 'exponential', delay: 5000 }, ...(opts.delay ? { delay: opts.delay } : {}) });
      return;
    }
    if (opts.delay) {
      // inline mode (development): a timer; lost on restart, and timers can't wait longer than ~24 days
      if (opts.delay < 2 ** 31 - 1) setTimeout(() => void this.add(name, data, { attempts }), opts.delay).unref();
      return;
    }
    const p = (async () => {
      for (let a = 1; a <= attempts; a++) {
        try {
          await this.run(name, data, a);
          return;
        } catch (e) {
          this.log.warn(`${name} failed (attempt ${a}/${attempts}): ${(e as Error).message}`);
          if (a < attempts) await new Promise((r) => setTimeout(r, 200 * a));
        }
      }
    })();
    this.inflight.add(p);
    void p.finally(() => this.inflight.delete(p)); // p never rejects: each attempt's error is caught and logged above
  }

  private async run(name: string, data: unknown, attempt: number) {
    const h = this.handlers.get(name);
    if (!h) throw new Error(`no handler for job ${name}`);
    await h(data, attempt);
  }

  /** Waits until queued work is done (tests; graceful shutdown in inline mode). */
  async drain(timeoutMs = 20_000) {
    const end = Date.now() + timeoutMs;
    if (!this.queue) {
      while (this.inflight.size && Date.now() < end) await Promise.allSettled([...this.inflight]);
      return;
    }
    while (Date.now() < end) {
      const c = await this.queue.getJobCounts('waiting', 'active', 'delayed', 'prioritized');
      if (!Object.values(c).some((n) => n > 0)) return;
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  async onModuleDestroy() {
    await this.drain(5000).catch(() => undefined);
    await this.worker?.close();
    await this.queue?.close();
    // BullMQ doesn't close connections it was given
    await this.workerConn?.quit().catch(() => undefined);
    await this.conn?.quit().catch(() => undefined);
  }
}
