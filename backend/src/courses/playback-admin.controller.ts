import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import type { Request } from 'express';
import type { AuthUser } from '../auth/auth.types';
import { clientIp } from '../auth/tokens.service';
import { CurrentUser, RequirePermission } from '../common/decorators/auth.decorators';
import { Text } from '../common/dto/fields';
import { ParseBigIntPipe } from '../common/pipes';
import { PlaybackAdminService, type SuspiciousWindow } from './playback-admin.service';

class LookupQuery {
  @IsString() @Length(12, 20) code: string;
}
class SuspiciousQuery {
  @IsOptional() @Type(() => Number) @IsIn([24, 168]) hours: SuspiciousWindow = 24;
}
class BlockDto {
  @Text(3, 300) reason: string;
}

/**
 * Course-video abuse, in the security section of the panel: the account behind a watermark code, accounts that look
 * shared or sold, stopping their playbacks and shutting them out. Viewing needs security.view, acting security.manage;
 * every lookup and action goes to the audit log.
 */
@ApiTags('admin · playback')
@Controller('admin/playback')
export class PlaybackAdminController {
  constructor(private svc: PlaybackAdminService) {}

  @RequirePermission('security.view') @Get('lookup') lookup(@CurrentUser() u: AuthUser, @Query() q: LookupQuery, @Req() req: Request) {
    return this.svc.lookup(u.id, q.code, clientIp(req));
  }
  @RequirePermission('security.view') @Get('suspicious') suspicious(@Query() q: SuspiciousQuery) {
    return this.svc.suspicious(q.hours);
  }
  @RequirePermission('security.view') @Get('blocks') blocks() {
    return this.svc.blocks();
  }
  @RequirePermission('security.view') @Get('users/:id') account(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.svc.account(id);
  }
  @RequirePermission('security.manage') @Post('users/:id/revoke') @HttpCode(200) revoke(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Req() req: Request) {
    return this.svc.revoke(u.id, id, clientIp(req));
  }
  @RequirePermission('security.manage') @Put('users/:id/block') block(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: BlockDto,
    @Req() req: Request,
  ) {
    return this.svc.block(u.id, id, d.reason, clientIp(req));
  }
  @RequirePermission('security.manage') @Delete('users/:id/block') unblock(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Req() req: Request) {
    return this.svc.unblock(u.id, id, clientIp(req));
  }
}
