import { Body, Controller, Get, Header, Param, Post, Query, Res } from '@nestjs/common';
import { ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import type { Response } from 'express';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { BigIntField, PageQuery, pageArgs, paged } from '../common/dto/common.dto';
import { Text } from '../common/dto/fields';
import { notFound } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { AppConfig } from '../config/app-config';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from './payments.service';

class AdminPaymentsQuery extends PageQuery {
  @IsOptional() @IsIn(['pending', 'paid', 'failed', 'refunded']) status?: string;
  @IsOptional() @IsIn(['event', 'course']) purpose?: string;
  @IsOptional() @BigIntField() userId?: bigint;
}
class RefundDto {
  @ApiProperty({ description: 'why; the money itself is returned from the Zarinpal panel' }) @Text(3, 250) reason: string;
}

const SAFE = {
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

@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(
    private payments: PaymentsService,
    private prisma: PrismaService,
    private cfg: AppConfig,
  ) {}

  /** Zarinpal sends the browser here: ?Authority=…&Status=OK|NOK. We verify, then redirect to the frontend. */
  @Public()
  @Get('payments/callback')
  async callback(@Query('Authority') authority: string | undefined, @Query('Status') status: string | undefined, @Res() res: Response) {
    res.redirect(302, await this.payments.callback(authority, status));
  }

  /** Development only (PAYMENT_DRIVER=mock): a fake bank page. */
  @Public()
  @Get('payments/mock/:authority')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
  async mock(@Param('authority') authority: string) {
    if (this.payments.gateway.name !== 'mock') throw notFound();
    const p = await this.prisma.payment.findUnique({ where: { authority } });
    if (!p) throw notFound();
    const cb = `${this.cfg.get('API_PUBLIC_URL')}/payments/callback?Authority=${encodeURIComponent(authority)}`;
    return `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>درگاه آزمایشی</title>
<body style="font-family:system-ui;max-width:420px;margin:80px auto;text-align:center">
<h2>درگاه پرداخت آزمایشی</h2><p>مبلغ: ${Number(p.amount).toLocaleString('fa-IR')} ریال</p>
<p><a href="${cb}&Status=OK" style="padding:10px 24px;background:#00629B;color:#fff;border-radius:6px;text-decoration:none">پرداخت موفق</a>
&nbsp; <a href="${cb}&Status=NOK">انصراف</a></p></body></html>`;
  }

  @Get('me/payments')
  async mine(@CurrentUser() me: AuthUser, @Query() q: PageQuery) {
    const where = { userId: me.id };
    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({ where, select: SAFE, orderBy: { createdAt: 'desc' }, ...pageArgs(q) }),
      this.prisma.payment.count({ where }),
    ]);
    return paged(items, total, q);
  }

  @Get('admin/payments')
  @RequirePermission('payments.view')
  async list(@Query() q: AdminPaymentsQuery) {
    const where: Prisma.PaymentWhereInput = {
      status: q.status,
      purpose: q.purpose,
      userId: q.userId,
      ...(q.q ? { OR: [{ refId: q.q }, { authority: q.q }, { user: { phone: { contains: q.q } } }] } : {}),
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
          enrollments: { select: { id: true, status: true, course: { select: { id: true, titleFa: true } } } },
        },
      }),
      this.prisma.payment.count({ where }),
      this.prisma.payment.groupBy({ by: ['status'], where: { purpose: q.purpose, userId: q.userId }, _sum: { amount: true, fee: true }, _count: { _all: true } }),
    ]);
    return { ...paged(items, total, q), totals: Object.fromEntries(sums.map((s) => [s.status, { count: s._count._all, amount: s._sum.amount ?? 0n, fee: s._sum.fee ?? 0n }])) };
  }

  @Post('admin/payments/:id/refund')
  @RequirePermission('payments.refund')
  refund(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: RefundDto) {
    return this.payments.refund(me.id, id, d.reason);
  }
}
