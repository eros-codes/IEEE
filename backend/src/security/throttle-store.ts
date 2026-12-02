import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import IORedis from 'ioredis';
import { AppConfig } from '../config/app-config';

// one round trip: count the hit, start the window on the first one, block once over the limit
const SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
local block = redis.call('PTTL', KEYS[2])
if block <= 0 and hits > tonumber(ARGV[2]) then
  redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
  block = tonumber(ARGV[3])
end
return { hits, ttl, block }`;

/**
 * Rate-limit counters in Redis when REDIS_URL is set, so all API instances (and restarts) share them.
 * Without Redis the throttler keeps them in memory (fine for a single process).
 */
@Injectable()
export class ThrottleStore implements OnModuleDestroy {
  private readonly log = new Logger('Throttle');
  readonly redis?: IORedis;
  constructor(cfg: AppConfig) {
    const url = cfg.get('REDIS_URL');
    if (url) this.redis = new IORedis(url, { maxRetriesPerRequest: 2, enableOfflineQueue: true, keyPrefix: 'ieee:throttle:' });
  }

  storage(): ThrottlerStorage | undefined {
    const r = this.redis;
    if (!r) return undefined;
    return {
      increment: async (key: string, ttl: number, limit: number, blockDuration: number, name: string): Promise<ThrottlerStorageRecord> => {
        try {
          const [hits, pttl, block] = (await r.eval(SCRIPT, 2, `${name}:${key}`, `${name}:${key}:block`, ttl, limit, blockDuration || ttl)) as [number, number, number];
          return { totalHits: hits, timeToExpire: Math.max(0, Math.ceil(pttl / 1000)), isBlocked: block > 0, timeToBlockExpire: Math.max(0, Math.ceil(block / 1000)) };
        } catch (e) {
          // Redis down: don't take the site down with it (lockouts in the DB still protect the login)
          this.log.error(`redis throttle failed, request allowed: ${(e as Error).message}`);
          return { totalHits: 0, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 };
        }
      },
    };
  }

  async onModuleDestroy() {
    await this.redis?.quit().catch(() => undefined);
  }
}
