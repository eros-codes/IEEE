import { Body, Controller, Get, HttpCode, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsIP, IsOptional, IsString, Length } from 'class-validator';
import type { Request } from 'express';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequirePermission } from '../common/decorators/auth.decorators';
import { PageQuery, pageArgs } from '../common/dto/common.dto';
import { badRequest } from '../common/errors';
import { normalizeIranMobile } from '../common/validators/iran';
import { contextOf, SecurityService } from './security.service';

class EventsQuery extends PageQuery {
  @IsOptional() @IsString() @Length(1, 40) type?: string;
  @IsOptional() @IsIP() ip?: string;
  @IsOptional() @IsString() @Length(3, 255) target?: string;
}
class UnlockDto {
  @IsOptional() @IsString() @Length(3, 255) target?: string; // phone or email
  @IsOptional() @IsIP() ip?: string;
}

/** Security log for admins: failed logins, lockouts, CSRF/origin/permission failures. */
@ApiTags('admin · security')
@Controller('admin/security')
export class SecurityController {
  constructor(private security: SecurityService) {}

  @RequirePermission('security.view') @Get('events')
  events(@Query() q: EventsQuery) {
    const target = q.target ? (normalizeIranMobile(q.target) ?? q.target.toLowerCase()) : undefined;
    return this.security.list({ type: q.type, ip: q.ip, target, ...pageArgs(q) });
  }

  @RequirePermission('security.view') @Get('summary')
  summary() {
    return this.security.summary();
  }

  @RequirePermission('security.manage') @Post('unlock') @HttpCode(200)
  unlock(@CurrentUser() u: AuthUser, @Body() d: UnlockDto, @Req() req: Request) {
    if (!d.target && !d.ip) throw badRequest('nothing_to_unlock', 'شماره/ایمیل یا IP را بفرستید');
    const target = d.target ? (normalizeIranMobile(d.target) ?? d.target.toLowerCase()) : undefined;
    return this.security.unlock(u.id, { target, ip: d.ip }, contextOf(req));
  }
}
