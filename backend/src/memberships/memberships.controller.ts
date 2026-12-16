import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequireAnyPermission, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { ApplyDto, CardDto, MembershipQuery, MembershipTermsDto, RejectDto, ReviewDto } from './memberships.dto';
import { MembershipsService } from './memberships.service';

@ApiTags('memberships')
@Controller()
export class MembershipsController {
  constructor(private memberships: MembershipsService) {}

  @Get('me/membership')
  mine(@CurrentUser() u: AuthUser) {
    return this.memberships.mine(u);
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
