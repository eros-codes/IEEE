import { Body, Controller, Delete, Get, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CurrentUser, Public } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import {
  ChangeEmailDto,
  ChangePasswordDto,
  ChangePhoneDto,
  ChangePhoneRequestDto,
  ConfirmEmailDto,
  PasswordLoginDto,
  RegisterDto,
  RequestLoginOtpDto,
  ResetPasswordDto,
  ResetPasswordRequestDto,
  VerifyLoginOtpDto,
} from './auth.dto';
import { AuthService } from './auth.service';
import type { AuthUser } from './auth.types';
import { TokensService } from './tokens.service';

const STRICT = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private auth: AuthService,
    private tokens: TokensService,
  ) {}

  @Public()
  @Throttle(STRICT)
  @Post('otp/request')
  @HttpCode(200)
  requestOtp(@Body() dto: RequestLoginOtpDto, @Req() req: Request) {
    return this.auth.requestLoginOtp(dto.phone, req);
  }

  @Public()
  @Throttle(STRICT)
  @Post('otp/verify')
  @HttpCode(200)
  verifyOtp(@Body() dto: VerifyLoginOtpDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.verifyLoginOtp(dto.phone, dto.code, req, res);
  }

  @Public()
  @Throttle(STRICT)
  @Post('register')
  register(@Body() dto: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.register(dto, req, res);
  }

  @Public()
  @Throttle(STRICT)
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: PasswordLoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.passwordLogin(dto.login, dto.password, req, res);
  }

  @Public()
  @Throttle(STRICT)
  @Post('password/reset/request')
  @HttpCode(200)
  resetRequest(@Body() dto: ResetPasswordRequestDto, @Req() req: Request) {
    return this.auth.requestPasswordReset(dto.phone, req);
  }

  @Public()
  @Throttle(STRICT)
  @Post('password/reset')
  @HttpCode(200)
  reset(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    return this.auth.resetPassword(dto.phone, dto.code, dto.newPassword, req);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.refresh(req.cookies?.[this.tokens.names.refresh], req, res);
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@CurrentUser() u: AuthUser | undefined, @Res({ passthrough: true }) res: Response) {
    return this.auth.logout(u?.sessionId, res);
  }

  /** Also hands out this session's CSRF token (send it back as X-CSRF-Token on POST/PUT/PATCH/DELETE). */
  @Get('me')
  async me(@CurrentUser() u: AuthUser) {
    return { ...(await this.auth.me(u.id)), csrfToken: this.auth.csrfFor(u.sessionId) };
  }

  @Throttle(STRICT)
  @Post('password')
  @HttpCode(200)
  changePassword(@CurrentUser() u: AuthUser, @Body() dto: ChangePasswordDto, @Req() req: Request) {
    return this.auth.changePassword(u.id, u.sessionId, dto.currentPassword, dto.newPassword, req);
  }

  @Throttle(STRICT)
  @Post('email/request')
  @HttpCode(200)
  emailRequest(@CurrentUser() u: AuthUser, @Body() dto: ChangeEmailDto, @Req() req: Request) {
    return this.auth.requestEmailCode(u.id, dto.email, req);
  }

  @Throttle(STRICT)
  @Post('email/confirm')
  @HttpCode(200)
  emailConfirm(@CurrentUser() u: AuthUser, @Body() dto: ConfirmEmailDto, @Req() req: Request) {
    return this.auth.confirmEmail(u.id, dto.email, dto.code, req);
  }

  @Throttle(STRICT)
  @Post('phone/request')
  @HttpCode(200)
  phoneRequest(@CurrentUser() u: AuthUser, @Body() dto: ChangePhoneRequestDto, @Req() req: Request) {
    return this.auth.requestPhoneChange(u.id, dto.phone, req);
  }

  @Throttle(STRICT)
  @Post('phone/confirm')
  @HttpCode(200)
  phoneConfirm(@CurrentUser() u: AuthUser, @Body() dto: ChangePhoneDto, @Req() req: Request) {
    return this.auth.confirmPhoneChange(u.id, dto.phone, dto.code, req);
  }

  @Get('sessions')
  sessions(@CurrentUser() u: AuthUser) {
    return this.auth.listSessions(u.id).then((items) => items.map((s) => ({ ...s, current: s.id === u.sessionId })));
  }

  @Delete('sessions/:id')
  revoke(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.auth.revokeSession(u.id, id);
  }

  @Post('sessions/revoke-others')
  @HttpCode(200)
  revokeOthers(@CurrentUser() u: AuthUser) {
    return this.auth.revokeOthers(u.id, u.sessionId);
  }
}
