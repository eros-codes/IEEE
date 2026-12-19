import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';

/** How long records of who signed in, from where and with what are kept (the privacy policy says six months; migration 27 uses the same 183 days). */
export const SECURITY_RETENTION_DAYS = 183;
const EVERY_MS = 24 * 3600_000;

/**
 * Removes security records older than SECURITY_RETENTION_DAYS: security events, sign-in codes, ended sign-in sessions
 * (with their IP and browser), video playbacks, and the IP on old audit entries (the entry itself, what a staff
 * member did, stays). Runs once a day on the process that works the queue.
 */
@Injectable()
export class RetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Retention');
  private timer?: NodeJS.Timeout;

  constructor(
    private prisma: PrismaService,
    private cfg: AppConfig,
  ) {}

  onModuleInit() {
    if (this.cfg.get('NODE_ENV') !== 'test' && this.cfg.get('QUEUE_WORKER')) {
      const run = () => void this.purge().catch((e: Error) => this.log.warn(`purge failed: ${e.message}`));
      setTimeout(run, 60_000).unref();
      this.timer = setInterval(run, EVERY_MS).unref();
    }
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async purge(now = new Date()) {
    const before = new Date(now.getTime() - SECURITY_RETENTION_DAYS * 86_400_000);
    const p = this.prisma;
    const playbacks = await p.playbackSession.deleteMany({ where: { lastSeenAt: { lt: before } } });
    // a session that ended (expired or revoked) before the cut
    const sessions = await p.authSession.deleteMany({ where: { OR: [{ expiresAt: { lt: before } }, { revokedAt: { lt: before } }] } });
    const codes = await p.otpCode.deleteMany({ where: { createdAt: { lt: before } } });
    // the logs the app may only append to: through the database function (migration 27), with its own 183 days
    const [logs] = await p.$queryRaw<{ events: bigint; audit_ips: bigint }[]>`SELECT * FROM purge_old_security_logs()`;
    const counts = { playbacks: playbacks.count, sessions: sessions.count, codes: codes.count, events: Number(logs.events), auditIps: Number(logs.audit_ips) };
    if (Object.values(counts).some(Boolean)) this.log.log(`older than ${SECURITY_RETENTION_DAYS} days removed: ${JSON.stringify(counts)}`);
    return counts;
  }
}
