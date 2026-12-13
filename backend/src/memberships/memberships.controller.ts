import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequireAnyPermission, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { ApplyDto, MembershipQuery, RejectDto, ReviewDto } from './memberships.dto';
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

  @Post('admin/memberships/:id/reject')
  @RequirePermission('members.review')
  reject(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: RejectDto) {
    return this.memberships.reject(me, id, dto);
  }
}
