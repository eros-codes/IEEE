import { Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { AfterCommit } from '../common/after-commit';
import { PageQuery, pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, notFound } from '../common/errors';
import { AppConfig } from '../config/app-config';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MockGateway, PaymentGateway, ZarinpalGateway } from './gateway';
import { AdminPaymentsQuery } from './payments.dto';
export const SAFE = {
  id: true,
  amount: true,
  purpose: true,
  gateway: true,
  status: true,
  refId: true,
  cardPanMasked: true,
  createdAt: true,
  paidAt: true,
  refundedAt: true,
  failureReason: true,
} as const;

export type Purpose = 'event' | 'course' | 'membership';
/** Zarinpal's smallest payment: 1,000 tomans. Prices are stored in rials. */
export const MIN_PAYMENT_RIALS = 10_000n;
type Tx = Prisma.TransactionClient;

/**
 * What a purpose does when its payment settles. Events register 'event' (phase 3), courses 'course' (phase 4).
 * onPaid runs inside the transaction that marks the payment paid, so both commit together.
 */
export interface PaymentHandler {
  /**
   * Asked before the gateway verify, with the payment row locked. Refusing leaves the payment unverified:
   * Zarinpal returns unverified money to the payer by itself (within about an hour), so nobody is charged
   * for a seat that is gone.
   */
  canAccept?(tx: Tx, paymentId: bigint): Promise<{ ok: true } | { ok: false; reason: string; message: string }>;
  /** Runs inside the payment's transaction: messages go to `after`, they are sent once it has committed. */
  onPaid(tx: Tx, paymentId: bigint, after: AfterCommit): Promise<{ redirectPath: string }>;
  onFailed?(paymentId: bigint): Promise<{ redirectPath: string }>;
  onRefunded?(tx: Tx, paymentId: bigint, actorId: bigint, after: AfterCommit): Promise<void>;
}

@Injectable()
export class PaymentsService {
  private readonly log = new Logger('Payments');
  readonly gateway: PaymentGateway;
  private handlers = new Map<Purpose, PaymentHandler>();

  constructor(
    private prisma: PrismaService,
    private cfg: AppConfig,
    private audit: AuditService,
  ) {
    const drv = cfg.get('PAYMENT_DRIVER');
    this.gateway = drv === 'mock' ? new MockGateway(cfg.get('API_PUBLIC_URL')) : new ZarinpalGateway(cfg.get('ZARINPAL_MERCHANT_ID')!, drv === 'zarinpal_sandbox');
  }

  register(purpose: Purpose, h: PaymentHandler) {
    this.handlers.set(purpose, h);
  }

  /** Creates a pending payment and asks the gateway for a pay URL. */
  async start(userId: bigint, amount: bigint, purpose: Purpose, description: string) {
    // amounts always come from our own rows (price, member price, discount) — never from the request
    if (amount <= 0n) throw badRequest('nothing_to_pay', 'مبلغی برای پرداخت نیست');
    if (amount < MIN_PAYMENT_RIALS) throw badRequest('amount_too_small', 'مبلغ کمتر از حداقل قابل پرداخت در درگاه (۱٬۰۰۰ تومان) است');
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { phone: true, email: true } });
    const p = await this.prisma.payment.create({ data: { userId, amount, purpose, gateway: this.gateway.name } });
    try {
      const g = await this.gateway.request({
        amount: Number(amount),
        description,
        callbackUrl: `${this.cfg.get('API_PUBLIC_URL')}/payments/callback`,
        mobile: user.phone,
        email: user.email,
        orderId: p.id.toString(),
      });
      await this.prisma.payment.update({ where: { id: p.id }, data: { authority: g.authority } });
      return { paymentId: p.id, payUrl: g.payUrl };
    } catch (e) {
      await this.prisma.payment.update({ where: { id: p.id }, data: { status: 'failed', failureReason: 'gateway request failed' } });
      this.log.error(`payment ${p.id}: ${(e as Error).message}`);
      throw badRequest('gateway_unavailable', 'درگاه پرداخت در دسترس نیست؛ چند دقیقهٔ دیگر دوباره امتحان کنید');
    }
  }

  /**
   * Gateway callback. Safe to call many times: the payment row is locked, a paid payment stays paid, and the
   * gateway is only asked to verify a pending one. Returns where to send the browser.
   */
  async callback(authority: string | undefined, status: string | undefined): Promise<string> {
    const app = this.cfg.get('APP_URL').replace(/\/$/, '');
    const result = (path: string, ok: boolean, id?: bigint, reason?: string) =>
      `${app}${path}${path.includes('?') ? '&' : '?'}payment=${ok ? 'success' : 'failed'}${id ? `&id=${id}` : ''}${reason ? `&reason=${encodeURIComponent(reason)}` : ''}`;
    if (!authority) return result('/payments/result', false);
    const p = await this.prisma.payment.findUnique({ where: { authority } });
    if (!p) return result('/payments/result', false);
    const handler = this.handlers.get(p.purpose as Purpose);
    if (!handler) throw new Error(`no payment handler for ${p.purpose}`);

    if (status !== 'OK') {
      await this.prisma.payment.updateMany({ where: { id: p.id, status: 'pending' }, data: { status: 'failed', failureReason: 'cancelled by user' } });
      const r = (await handler.onFailed?.(p.id)) ?? { redirectPath: '/payments/result' };
      return result(r.redirectPath, false, p.id);
    }

    type Outcome = { ok: boolean; path: string; fresh: boolean; reason?: string };
    const after = new AfterCommit();
    const outcome = await this.prisma.$transaction(
      async (tx): Promise<Outcome> => {
        await tx.$queryRaw`SELECT id FROM payments WHERE id = ${p.id} FOR UPDATE`;
        const cur = await tx.payment.findUniqueOrThrow({ where: { id: p.id } });
        if (cur.status === 'paid') return { ok: true, path: (await handler.onPaid(tx, cur.id, after)).redirectPath, fresh: false };
        if (cur.status !== 'pending') return { ok: false, path: '/payments/result', fresh: false };
        const can = (await handler.canAccept?.(tx, cur.id)) ?? { ok: true as const };
        if (!can.ok) {
          await tx.payment.update({ where: { id: cur.id }, data: { status: 'failed', failureReason: `not verified: ${can.reason} — ${can.message}`.slice(0, 300) } });
          this.log.warn(`payment ${cur.id} not verified (${can.reason}); the gateway returns the money to the payer`);
          return { ok: false, path: '/payments/result', fresh: false, reason: can.reason };
        }
        const v = await this.gateway.verify(Number(cur.amount), authority);
        if (!v.ok) {
          await tx.payment.update({ where: { id: cur.id }, data: { status: 'failed', failureReason: `verify ${v.code}${v.message ? `: ${v.message}` : ''}`.slice(0, 300) } });
          return { ok: false, path: '/payments/result', fresh: false };
        }
        await tx.payment.update({
          where: { id: cur.id },
          data: { status: 'paid', paidAt: new Date(), refId: v.refId!, cardPanMasked: v.cardPan ?? null, fee: v.fee !== undefined ? BigInt(v.fee) : null, failureReason: null },
        });
        return { ok: true, path: (await handler.onPaid(tx, cur.id, after)).redirectPath, fresh: true };
      },
      { timeout: 30_000 },
    );
    await after.run(); // committed: now the SMS ("payment done") can go out
    if (outcome.fresh)
      await this.audit.log({ actorId: p.userId, action: 'payment.paid', entityType: 'payments', entityId: p.id, details: { amount: p.amount.toString(), purpose: p.purpose } });
    if (!outcome.ok) {
      const r = (await handler.onFailed?.(p.id)) ?? { redirectPath: '/payments/result' };
      return result(r.redirectPath, false, p.id, outcome.reason);
    }
    return result(outcome.path, true, p.id);
  }

  /**
   * Marks a payment refunded. The money itself is returned from the Zarinpal panel (or by card transfer);
   * this records it and lets the purpose release what was bought.
   */
  async refund(actorId: bigint, paymentId: bigint, reason: string) {
    const p = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!p) throw notFound();
    if (p.status !== 'paid') throw badRequest('not_paid', 'فقط پرداخت‌های موفق قابل بازگشت‌اند');
    const after = new AfterCommit();
    await this.prisma.$transaction(async (tx) => {
      // conditional update: two refund clicks at once can't both run the handlers
      const r = await tx.payment.updateMany({
        where: { id: paymentId, status: 'paid' },
        data: { status: 'refunded', refundedAt: new Date(), refundedBy: actorId, failureReason: `refund: ${reason}`.slice(0, 300) },
      });
      if (!r.count) throw badRequest('not_paid', 'فقط پرداخت‌های موفق قابل بازگشت‌اند');
      await this.handlers.get(p.purpose as Purpose)?.onRefunded?.(tx, paymentId, actorId, after);
      await this.audit.log({ actorId, action: 'payment.refund', entityType: 'payments', entityId: paymentId, details: { amount: p.amount.toString(), reason } }, tx);
    });
    await after.run();
    return { ok: true };
  }

  /** Development only (PAYMENT_DRIVER=mock): a fake bank page. */
  async mock(authority: string) {
    if (this.gateway.name !== 'mock') throw notFound();
    const p = await this.prisma.payment.findUnique({ where: { authority } });
    if (!p) throw notFound();
    const cb = `${this.cfg.get('API_PUBLIC_URL')}/payments/callback?Authority=${encodeURIComponent(authority)}`;
    return `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>درگاه آزمایشی</title>
<body style="font-family:system-ui;max-width:420px;margin:80px auto;text-align:center">
<h2>درگاه پرداخت آزمایشی</h2><p>مبلغ: ${Number(p.amount).toLocaleString('fa-IR')} ریال</p>
<p><a href="${cb}&Status=OK" style="padding:10px 24px;background:#00629B;color:#fff;border-radius:6px;text-decoration:none">پرداخت موفق</a>
&nbsp; <a href="${cb}&Status=NOK">انصراف</a></p></body></html>`;
  }

  async mine(me: AuthUser, q: PageQuery) {
    const where = { userId: me.id };
    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({ where, select: SAFE, orderBy: { createdAt: 'desc' }, ...pageArgs(q) }),
      this.prisma.payment.count({ where }),
    ]);
    return paged(items, total, q);
  }

  async list(q: AdminPaymentsQuery) {
    const where: Prisma.PaymentWhereInput = {
      status: q.status,
      purpose: q.purpose,
      userId: q.userId,
      ...(q.q ? { OR: [{ refId: q.q }, { authority: q.q }, { user: { phone: { contains: q.q } } }] } : {}),
      // a pre-sale buyer asked for their money back: still paid, the enrollment still active
      ...(q.refundRequested ? { status: 'paid', enrollments: { some: { status: 'active', refundRequestedAt: { not: null } } } } : {}),
    };
    const [items, total, sums] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(q),
        include: {
          user: { select: { id: true, firstNameFa: true, lastNameFa: true, phone: true } },
          refundedBy2: { select: { firstNameFa: true, lastNameFa: true } },
          // what was bought
          eventRegistrations: { select: { id: true, status: true, event: { select: { id: true, titleFa: true } }, team: { select: { name: true } } } },
          enrollments: { select: { id: true, status: true, refundRequestedAt: true, refundRequestNote: true, course: { select: { id: true, titleFa: true } } } },
          memberships: { select: { id: true, status: true } },
        },
      }),
      this.prisma.payment.count({ where }),
      this.prisma.payment.groupBy({ by: ['status'], where: { purpose: q.purpose, userId: q.userId }, _sum: { amount: true, fee: true }, _count: { _all: true } }),
    ]);
    return { ...paged(items, total, q), totals: Object.fromEntries(sums.map((s) => [s.status, { count: s._count._all, amount: s._sum.amount ?? 0n, fee: s._sum.fee ?? 0n }])) };
  }
}
