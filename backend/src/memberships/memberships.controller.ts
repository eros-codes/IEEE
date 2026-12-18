import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequireAnyPermission, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { ApplyDto, CardDto, MembershipQuery, MembershipTermsDto, RejectDto, ReviewDto, SetTierDto, TierDiscountsDto } from './memberships.dto';
import { MembershipsService } from './memberships.service';
import { TiersService } from './tiers.service';

@ApiTags('memberships')
@Controller()
export class MembershipsController {
  constructor(
    private memberships: MembershipsService,
    private tiers: TiersService,
  ) {}

  /** The member's request, payment and card; for members also their tier and the discount it gives. */
  @Get('me/membership')
  async mine(@CurrentUser() u: AuthUser) {
    const m = await this.memberships.mine(u);
    if (!m) return null;
    const s = await this.tiers.standing(u.id);
    return { ...m, tier: s.tier, graduate: s.graduate, discount: s.best };
  }

  /** Apply, or re-apply after a rejection. Needs a completed profile. */
  @Post('me/membership')
  apply(@CurrentUser() u: AuthUser, @Body() dto: ApplyDto) {
    return this.memberships.apply(u, dto);
  }

  /** An approved request: pay the one-time fee (redirects to the bank). */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('me/membership/pay')
  @HttpCode(200)
  pay(@CurrentUser() u: AuthUser) {
    return this.memberships.pay(u);
  }

  /** The one-time fee and the charity's share (public: the membership page shows them). */
  @Public()
  @Get('membership/terms')
  terms() {
    return this.memberships.terms();
  }

  /** Percent off courses and events for each tier and for graduates (public: the membership page shows them). */
  @Public()
  @Get('membership/tier-discounts')
  tierDiscounts() {
    return this.tiers.discounts();
  }

  @Put('admin/memberships/tier-discounts')
  @RequirePermission('members.review')
  setTierDiscounts(@CurrentUser() me: AuthUser, @Body() dto: TierDiscountsDto) {
    return this.tiers.setDiscounts(me, dto);
  }

  @Put('admin/memberships/terms')
  @RequirePermission('members.review')
  setTerms(@CurrentUser() me: AuthUser, @Body() dto: MembershipTermsDto) {
    return this.memberships.setTerms(me, dto);
  }

  /** Fees collected, the charity's share, cards still to hand out. */
  @Get('admin/memberships/report')
  @RequireAnyPermission('members.review', 'members.view')
  report() {
    return this.memberships.report();
  }

  @Get('admin/memberships')
  @RequireAnyPermission('members.review', 'members.view')
  list(@Query() q: MembershipQuery) {
    return this.memberships.list(q);
  }

  @Get('admin/memberships/:id')
  @RequireAnyPermission('members.review', 'members.view')
  one(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.memberships.one(id);
  }

  @Post('admin/memberships/:id/approve')
  @RequirePermission('members.review')
  approve(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: ReviewDto) {
    return this.memberships.approve(me, id, dto);
  }

  /** Move a member to another tier, with the reason (kept in the tier history). */
  @Put('admin/memberships/:id/tier')
  @RequirePermission('members.review')
  setTier(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: SetTierDto) {
    return this.tiers.setTier(me, id, dto.tier, dto.reason);
  }

  /** The member's tier and how it got there. */
  @Get('admin/memberships/:id/tier')
  @RequireAnyPermission('members.review', 'members.view')
  tierHistory(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.tiers.history(id);
  }

  /** The member's RFID card (its UID), or null to take it back. */
  @Put('admin/memberships/:id/card')
  @RequirePermission('members.review')
  card(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: CardDto) {
    return this.memberships.setCard(me, id, dto);
  }

  @Post('admin/memberships/:id/reject')
  @RequirePermission('members.review')
  reject(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: RejectDto) {
    return this.memberships.reject(me, id, dto);
  }
}
