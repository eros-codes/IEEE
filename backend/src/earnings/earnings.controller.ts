import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequirePermission } from '../common/decorators/auth.decorators';
import { PageQuery } from '../common/dto/common.dto';
import { ParseBigIntPipe } from '../common/pipes';
import { CreatePayoutDto, EarningsQuery, PaidDto, PayoutInfoDto, PayoutsQuery } from './earnings.dto';
import { EarningsService } from './earnings.service';

@ApiTags('instructor earnings & payouts')
@Controller()
export class EarningsController {
  constructor(private earningsService: EarningsService) {}

  // ───────── instructor ─────────
  @RequirePermission('earnings.view_own') @Get('me/earnings') mine(@CurrentUser() u: AuthUser, @Query() q: PageQuery) {
    return this.earningsService.mine(u, q);
  }

  @RequirePermission('earnings.view_own') @Get('me/payout-info') info(@CurrentUser() u: AuthUser) {
    return this.earningsService.info(u);
  }

  @RequirePermission('earnings.view_own') @Put('me/payout-info') setInfo(@CurrentUser() u: AuthUser, @Body() d: PayoutInfoDto) {
    return this.earningsService.setInfo(u, d);
  }

  // ───────── finance ─────────
  @RequirePermission('payouts.manage') @Get('admin/earnings') earnings(@Query() q: EarningsQuery) {
    return this.earningsService.earnings(q);
  }

  /** Per instructor: what can be paid now, and where to. Reading the full IBAN is audit-logged. */
  @RequirePermission('payouts.manage') @Get('admin/instructors/balances') balances() {
    return this.earningsService.balances();
  }

  @RequirePermission('payouts.manage') @Get('admin/instructors/:id/payout-info') fullInfo(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.earningsService.fullInfo(u, id);
  }

  @RequirePermission('payouts.manage') @Get('admin/payouts') payouts(@Query() q: PayoutsQuery) {
    return this.earningsService.payouts(q);
  }

  /** Draft payout from available earnings (all of them, or the sales listed). Open clawbacks (refunds after an
   *  earlier payout) are always netted in, so a debt can't be skipped by picking rows. */
  @RequirePermission('payouts.manage') @Post('admin/payouts') create(@CurrentUser() u: AuthUser, @Body() d: CreatePayoutDto) {
    return this.earningsService.create(u, d);
  }

  /**
   * After the bank transfer: record its tracking number. The amount is the one shown on the draft — the sum that
   * was transferred — and never changes here. A sale refunded while it sat on the draft was still paid to the
   * instructor, so it becomes a clawback (netted against the next payout) instead of silently leaving the payout.
   */
  @RequirePermission('payouts.manage') @Post('admin/payouts/:id/paid') @HttpCode(200) paid(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: PaidDto,
  ) {
    return this.earningsService.paid(u, id, d);
  }

  @RequirePermission('payouts.manage') @Post('admin/payouts/:id/cancel') @HttpCode(200) cancel(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.earningsService.cancel(u, id);
  }
}
