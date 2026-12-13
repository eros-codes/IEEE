import { Body, Controller, Get, Header, Param, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { PageQuery } from '../common/dto/common.dto';
import { ParseBigIntPipe } from '../common/pipes';
import { AdminPaymentsQuery, RefundDto } from './payments.dto';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(private payments: PaymentsService) {}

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
  mock(@Param('authority') authority: string) {
    return this.payments.mock(authority);
  }

  @Get('me/payments')
  mine(@CurrentUser() me: AuthUser, @Query() q: PageQuery) {
    return this.payments.mine(me, q);
  }

  @Get('admin/payments')
  @RequirePermission('payments.view')
  list(@Query() q: AdminPaymentsQuery) {
    return this.payments.list(q);
  }

  @Post('admin/payments/:id/refund')
  @RequirePermission('payments.refund')
  refund(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: RefundDto) {
    return this.payments.refund(me.id, id, d.reason);
  }
}
