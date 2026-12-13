import { Injectable, Logger } from '@nestjs/common';
import type { Request } from 'express';
import { withDetails } from '../common/details';
import { tooMany } from '../common/errors';
import { AppConfig } from '../config/app-config';
import { Prisma } from '../generated/prisma/client';
import { MailService } from '../notify/mail.service';
import { PrismaService } from '../prisma/prisma.service';

/** What goes in security_events. Failures feed the lockouts; the rest is for review. */
export type SecurityEventType =
  | 'login_failed' // wrong password
  | 'otp_failed' // wrong SMS / email code (login, reset, phone/email change)
  | 'login_success'
  | 'account_locked'
  | 'ip_blocked'
  | 'unlocked' // by an admin
  | 'refresh_invalid' // unknown / revoked / expired refresh token
  | 'refresh_reuse' // an already-rotated refresh token came back → session revoked (token theft)
  | 'otp_ip_limit' // too many codes requested from one IP (SMS bombing)
  | 'otp_global_limit' // the daily SMS budget of the whole site ran out
  | 'phone_changed'
  | 'email_changed'
  | 'file_denied' // someone tried to open a private upload without access
  | 'csrf_failed'
  | 'origin_blocked'
  | 'forbidden' // logged-in user hit an admin route without the permission
  | 'admin_ip_blocked'
  | 'http_blocked' // plain http in production
  | 'password_changed'
  | 'password_reset';

const FAILURES: SecurityEventType[] = ['login_failed', 'otp_failed'];

export interface SecurityContext {
  ip?: string | null;
  userAgent?: string | null;
  path?: string | null;
}

export function contextOf(req: Request): SecurityContext {
  return {
    ip: (req.ip ?? req.socket?.remoteAddress ?? '').slice(0, 45) || null,
    userAgent: req.headers['user-agent']?.slice(0, 300) ?? null,
    path: (req.originalUrl ?? req.url).split('?')[0].slice(0, 300),
  };
}

/**
 * Lockouts are computed from security_events (not memory), so they hold across restarts and several API instances.
 * Account: LOCKOUT_MAX_FAILURES wrong passwords/codes within LOCKOUT_WINDOW_MIN → locked until the oldest of
 * them ages out of the window; a successful login or an admin unlock resets the count.
 * IP: IP_BLOCK_MAX_FAILURES failures (any accounts) in the window → that IP can't use the login routes.
 */
@Injectable()
export class SecurityService {
  private readonly log = new Logger('Security');
  constructor(
    private prisma: PrismaService,
    private cfg: AppConfig,
    private mail: MailService,
  ) {}

  async record(type: SecurityEventType, ctx: SecurityContext, extra: { userId?: bigint | null; target?: string | null; details?: Record<string, unknown> } = {}) {
    try {
      await this.prisma.securityEvent.create({
        data: {
          eventType: type,
          userId: extra.userId ?? null,
          target: extra.target?.slice(0, 255) ?? null,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          path: ctx.path ?? null,
          details: (extra.details as Prisma.InputJsonValue) ?? undefined,
        },
      });
    } catch (e) {
      this.log.error(`security event not stored: ${(e as Error).message}`);
    }
    if (!FAILURES.includes(type) && type !== 'login_success') this.log.warn(`${type} ip=${ctx.ip ?? '-'} target=${mask(extra.target)} path=${ctx.path ?? '-'}`);
  }

  private since() {
    return new Date(Date.now() - this.cfg.get('LOCKOUT_WINDOW_MIN') * 60_000);
  }

  /** Failures that still count for this account: inside the window and after the last success / unlock. */
  private async accountFailures(target: string) {
    const reset = await this.prisma.securityEvent.findFirst({
      where: { target, eventType: { in: ['login_success', 'unlocked'] } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const from = reset && reset.createdAt > this.since() ? reset.createdAt : this.since();
    return this.prisma.securityEvent.findMany({
      where: { target, eventType: { in: FAILURES }, createdAt: { gt: from } },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    });
  }

  private async ipFailures(ip: string) {
    const reset = await this.prisma.securityEvent.findFirst({ where: { ip, eventType: 'unlocked', target: null }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
    const from = reset && reset.createdAt > this.since() ? reset.createdAt : this.since();
    return this.prisma.securityEvent.count({ where: { ip, eventType: { in: FAILURES }, createdAt: { gt: from } } });
  }

  /** Throws 429 when the account or the IP is locked. Call before checking a password / code. */
  async assertAllowed(target: string, ctx: SecurityContext) {
    if (ctx.ip && (await this.ipFailures(ctx.ip)) >= this.cfg.get('IP_BLOCK_MAX_FAILURES')) {
      throw tooMany('ip_blocked', 'به‌خاطر تلاش‌های ناموفق زیاد، ورود از این شبکه موقتاً بسته شده است؛ کمی بعد دوباره امتحان کنید', {
        retryAfterSec: this.cfg.get('LOCKOUT_WINDOW_MIN') * 60,
      });
    }
    const f = await this.accountFailures(target);
    const max = this.cfg.get('LOCKOUT_MAX_FAILURES');
    if (f.length >= max) {
      const until = f[f.length - max].createdAt.getTime() + this.cfg.get('LOCKOUT_WINDOW_MIN') * 60_000;
      throw tooMany('account_locked', 'به‌خاطر تلاش‌های ناموفق زیاد، این حساب موقتاً قفل شده است', { retryAfterSec: Math.max(1, Math.ceil((until - Date.now()) / 1000)) });
    }
  }

  /** A wrong password / code. Locks (and alerts) when it reaches a threshold. */
  async failure(type: 'login_failed' | 'otp_failed', target: string, ctx: SecurityContext, userId?: bigint | null, details?: Record<string, unknown>) {
    await this.record(type, ctx, { target, userId, details });
    const n = (await this.accountFailures(target)).length;
    if (n === this.cfg.get('LOCKOUT_MAX_FAILURES')) {
      await this.record('account_locked', ctx, { target, userId, details: { failures: n } });
      await this.alert(
        `حساب ${mask(target)} قفل شد`,
        `${n} تلاش ناموفق در ${this.cfg.get('LOCKOUT_WINDOW_MIN')} دقیقه.\nIP: ${ctx.ip ?? '-'}\nUser-Agent: ${ctx.userAgent ?? '-'}`,
      );
    }
    if (ctx.ip && (await this.ipFailures(ctx.ip)) === this.cfg.get('IP_BLOCK_MAX_FAILURES')) {
      await this.record('ip_blocked', ctx, { details: { failures: this.cfg.get('IP_BLOCK_MAX_FAILURES') } });
      await this.alert(`IP ${ctx.ip} مسدود شد`, `${this.cfg.get('IP_BLOCK_MAX_FAILURES')} تلاش ناموفق روی حساب‌های مختلف در ${this.cfg.get('LOCKOUT_WINDOW_MIN')} دقیقه.`);
    }
  }

  success(target: string, userId: bigint, ctx: SecurityContext) {
    return this.record('login_success', ctx, { target, userId });
  }

  /** Runs `fn` (a password/code check). Wrong answers are counted; lockouts are enforced first. */
  async guarded<T>(
    type: 'login_failed' | 'otp_failed',
    target: string,
    ctx: SecurityContext,
    fn: () => Promise<T>,
    wrongCodes = ['bad_credentials', 'otp_wrong', 'wrong_password'],
  ): Promise<T> {
    await this.assertAllowed(target, ctx);
    try {
      return await fn();
    } catch (e) {
      const code = (e as { getResponse?: () => unknown }).getResponse?.() as { code?: string } | undefined;
      if (code?.code && wrongCodes.includes(code.code)) await this.failure(type, target, ctx);
      throw e;
    }
  }

  /** A stolen refresh token was used: tell the security mailbox (the session is already revoked). */
  alertReuse(userId: bigint, ctx: SecurityContext) {
    return this.alert(
      `توکن نشست کاربر ${userId} دوباره استفاده شد`,
      `یک refresh token قدیمی دوباره فرستاده شد؛ یعنی یک نسخه از آن جای دیگری است. نشست باطل شد.\nIP: ${ctx.ip ?? '-'}\nUser-Agent: ${ctx.userAgent ?? '-'}`,
    );
  }

  async alert(subject: string, text: string) {
    const to = this.cfg.get('SECURITY_ALERT_EMAIL');
    if (!to) return;
    await this.mail.send(to, `[امنیت IEEE تبریز] ${subject}`, text).catch((e) => this.log.error(`alert mail failed: ${(e as Error).message}`));
  }

  // ───────── admin view ─────────
  async list(q: { type?: string; ip?: string; target?: string; skip: number; take: number }) {
    const where: Prisma.SecurityEventWhereInput = { ...(q.type ? { eventType: q.type } : {}), ...(q.ip ? { ip: q.ip } : {}), ...(q.target ? { target: q.target } : {}) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.securityEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: q.skip,
        take: q.take,
        include: { user: { select: { id: true, firstNameFa: true, lastNameFa: true } } },
      }),
      this.prisma.securityEvent.count({ where }),
    ]);
    return { items: items.map(withDetails), total };
  }

  /** Last 24h at a glance: counts per type, noisiest IPs, accounts locked right now. */
  async summary() {
    const day = new Date(Date.now() - 86_400_000);
    const byType = await this.prisma.securityEvent.groupBy({ by: ['eventType'], where: { createdAt: { gt: day } }, _count: { _all: true } });
    const ips = await this.prisma.securityEvent.groupBy({
      by: ['ip'],
      where: { createdAt: { gt: day }, eventType: { in: FAILURES }, ip: { not: null } },
      _count: { _all: true },
      orderBy: { _count: { ip: 'desc' } },
      take: 10,
    });
    const candidates = await this.prisma.securityEvent.findMany({
      where: { eventType: 'account_locked', createdAt: { gt: this.since() } },
      distinct: ['target'],
      select: { target: true },
    });
    const locked: { target: string; retryAfterSec: number }[] = [];
    for (const c of candidates) {
      try {
        await this.assertAllowed(c.target!, {});
      } catch (e) {
        const d = (e as { getResponse: () => { details?: { retryAfterSec?: number } } }).getResponse().details;
        locked.push({ target: c.target!, retryAfterSec: d?.retryAfterSec ?? 0 });
      }
    }
    return {
      last24h: Object.fromEntries(byType.map((x) => [x.eventType, x._count._all])),
      topFailingIps: ips.flatMap((x) => (x.ip ? [{ ip: x.ip, failures: x._count._all }] : [])), // the query already skips rows with no ip
      lockedAccounts: locked,
    };
  }

  /** Resets the failure count of an account and/or an IP (the history stays). */
  async unlock(actorId: bigint, d: { target?: string; ip?: string }, ctx: SecurityContext) {
    if (d.target) await this.record('unlocked', ctx, { target: d.target, userId: actorId });
    // an IP unlock is stored on that IP with no target, which is what ipFailures looks for
    if (d.ip) await this.record('unlocked', { ...ctx, ip: d.ip }, { userId: actorId, details: { by: actorId.toString(), adminIp: ctx.ip ?? null } });
    return { ok: true };
  }
}

/** 0912***4567 / a***@x.com — enough to recognise, not enough to collect. */
export function mask(t?: string | null) {
  if (!t) return '-';
  if (t.includes('@')) return t.replace(/^(.).*(@.*)$/, '$1***$2');
  return t.length > 6 ? `${t.slice(0, 4)}***${t.slice(-4)}` : '***';
}
