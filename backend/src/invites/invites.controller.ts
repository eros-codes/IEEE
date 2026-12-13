import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { CreateInviteDto, InviteQuery } from './invites.dto';
import { InvitesService } from './invites.service';

@ApiTags('staff invites')
@Controller()
export class InvitesController {
  constructor(private invites: InvitesService) {}

  @Get('admin/invites')
  @RequirePermission('users.manage_roles')
  list(@Query() q: InviteQuery) {
    return this.invites.list(q);
  }

  @Post('admin/invites')
  @RequirePermission('users.manage_roles')
  create(@CurrentUser() me: AuthUser, @Body() dto: CreateInviteDto) {
    return this.invites.create(me, dto);
  }

  @Delete('admin/invites/:id')
  @RequirePermission('users.manage_roles')
  cancel(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.invites.cancel(me, id);
  }

  /** Invite landing page: who is invited for what. */
  @Public()
  @Get('invites/:token')
  preview(@Param('token') token: string) {
    return this.invites.preview(token);
  }

  /** The invited person logs in (or signs up) with the invited phone, then accepts. */
  @Post('invites/:token/accept')
  accept(@CurrentUser() me: AuthUser, @Param('token') token: string) {
    return this.invites.accept(me, token);
  }
}
