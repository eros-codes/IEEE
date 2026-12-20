import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { Request, Response } from 'express';
import { badRequest, conflict, unauthorized } from '../common/errors';
import { normalizeIranMobile } from '../common/validators/iran';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RbacService } from '../rbac/rbac.service';
import { OtpService } from './otp.service';
import { RegisterDto } from './auth.dto';
import { MailService } from '../notify/mail.service';
import { SmsService } from '../notify/sms.service';
import { contextOf, SecurityService } from '../security/security.service';
import { clientIp, TokensService } from './tokens.service';

/** Fields of `users` that may leave the API. password_hash and the identity numbers never do from here. */
export const PUBLIC_USER = {
  id: true,
  phone: true,
  phoneVerifiedAt: true,
  email: true,
  emailVerifiedAt: true,
  firstNameFa: true,
  lastNameFa: true,
  firstNameEn: true,
  lastNameEn: true,
  avatarUrl: true,
  preferredLang: true,
  profileCompletedAt: true,
  isActive: true,
  createdAt: true,
} as const;

// a real argon2 hash, used so wrong-login timing is the same whether or not the account exists
const DUMMY_HASH = '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHRzb21lc2FsdA$J0kD3H9cJ3ZKUkU1d4t6l6vQ3V2b4n8o0j1v2t3n4m8';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private otp: OtpService,
    private tokens: TokensService,
    private audit: AuditService,
    private rbac: RbacService,
    private security: SecurityService,
    private sms: SmsService,
    private mail: MailService,
  ) {}

  async requestLoginOtp(phone: string, req: Request) {
    return this.otp.send(phone, 'sms', 'login', contextOf(req));
  }

  /** Existing user → logged in. New phone → { isNew: true, signupToken } to finish /auth/register. */
  async verifyLoginOtp(phone: string, code: string, req: Request, res: Response) {
    const ctx = contextOf(req);
    await this.security.guarded('otp_failed', phone, ctx, () => this.otp.verify(phone, 'login', code));
    const user = await this.prisma.user.findUnique({ where: { phone }, select: { id: true, isActive: true, phoneVerifiedAt: true } });
    if (!user) return { isNew: true, signupToken: this.tokens.signSignup(phone) };
    if (!user.isActive) throw unauthorized('account_disabled', 'حساب کاربری شما غیرفعال شده است');
    if (!user.phoneVerifiedAt) await this.prisma.user.update({ where: { id: user.id }, data: { phoneVerifiedAt: new Date() } });
    const s = await this.tokens.startSession(user.id, req, res);
    await this.security.success(phone, user.id, ctx);
    return { isNew: false, user: await this.me(user.id), csrfToken: this.tokens.csrfFor(s.sessionId) };
  }

  async register(dto: RegisterDto, req: Request, res: Response) {
    const phone = this.tokens.verifySignup(dto.signupToken);
    if (!phone) throw badRequest('signup_expired', 'مهلت ثبت‌نام تمام شده است؛ دوباره شماره را تأیید کنید');
    if (await this.prisma.user.findUnique({ where: { phone }, select: { id: true } })) throw conflict('phone_taken', 'این شماره قبلاً ثبت‌نام کرده است؛ وارد شوید');
    if (await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } })) throw conflict('email_taken', 'این ایمیل قبلاً استفاده شده است');
    const user = await this.prisma.user.create({
      data: {
        phone,
        phoneVerifiedAt: new Date(),
        email: dto.email,
        firstNameFa: dto.firstNameFa,
        lastNameFa: dto.lastNameFa,
        firstNameEn: dto.firstNameEn ?? null,
        lastNameEn: dto.lastNameEn ?? null,
      },
      select: { id: true },
    });
    await this.audit.log({ actorId: user.id, action: 'user.register', entityType: 'users', entityId: user.id, ip: clientIp(req) });
    const s = await this.tokens.startSession(user.id, req, res);
    return { user: await this.me(user.id), csrfToken: this.tokens.csrfFor(s.sessionId) };
  }

  async passwordLogin(login: string, password: string, req: Request, res: Response) {
    const phone = normalizeIranMobile(login);
    const target = phone ?? login.trim().toLowerCase();
    const ctx = contextOf(req);
    const user = await this.security.guarded('login_failed', target, ctx, async () => {
      const u = await this.prisma.user.findFirst({ where: phone ? { phone } : { email: target }, select: { id: true, passwordHash: true, isActive: true } });
      // argon2 runs even for unknown accounts, so timing doesn't tell which logins exist
      const ok = await argon2.verify(u?.passwordHash ?? DUMMY_HASH, password).catch(() => false);
      if (!u || !u.passwordHash || !ok) throw unauthorized('bad_credentials', 'نام کاربری یا رمز عبور اشتباه است');
      return u;
    });
    if (!user.isActive) throw unauthorized('account_disabled', 'حساب کاربری شما غیرفعال شده است');
    const s = await this.tokens.startSession(user.id, req, res);
    await this.security.success(target, user.id, ctx);
    return { user: await this.me(user.id), csrfToken: this.tokens.csrfFor(s.sessionId) };
  }

  async requestPasswordReset(phone: string, req: Request) {
    // same answer whether or not the phone exists (no SMS is sent to unknown numbers)
    const exists = await this.prisma.user.findUnique({ where: { phone }, select: { id: true } });
    if (!exists) return this.otp.shape();
    return this.otp.send(phone, 'sms', 'reset_password', contextOf(req));
  }

  /** The reset "link" is a 5-digit SMS code: valid OTP_TTL_SEC (2 min), single use, OTP_MAX_ATTEMPTS tries, plus the account lockout. */
  async resetPassword(phone: string, code: string, newPassword: string, req: Request) {
    const ctx = contextOf(req);
    await this.security.guarded('otp_failed', phone, ctx, () => this.otp.verify(phone, 'reset_password', code));
    const user = await this.prisma.user.findUnique({ where: { phone }, select: { id: true } });
    if (!user) throw badRequest('otp_expired', 'کد منقضی شده است؛ دوباره کد بگیرید');
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await argon2.hash(newPassword), updatedAt: new Date() } }),
      this.prisma.authSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.log({ actorId: user.id, action: 'user.password_reset', entityType: 'users', entityId: user.id, ip: clientIp(req) });
    await this.security.record('password_reset', ctx, { target: phone, userId: user.id });
    return { ok: true };
  }

  /** Sets or changes the password; other sessions are signed out. */
  async changePassword(userId: bigint, sessionId: bigint, current: string | undefined, next: string, req: Request) {
    const ctx = contextOf(req);
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true, phone: true } });
    // a stolen session can't brute-force the current password either
    await this.security.guarded('login_failed', u.phone, ctx, async () => {
      if (u.passwordHash && !(current && (await argon2.verify(u.passwordHash, current).catch(() => false)))) throw badRequest('wrong_password', 'رمز عبور فعلی اشتباه است');
    });
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await argon2.hash(next), updatedAt: new Date() } }),
      this.prisma.authSession.updateMany({ where: { userId, revokedAt: null, id: { not: sessionId } }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.log({ actorId: userId, action: 'user.password_change', entityType: 'users', entityId: userId, ip: ctx.ip });
    await this.security.record('password_changed', ctx, { target: u.phone, userId });
    return { ok: true };
  }

  async requestEmailCode(userId: bigint, email: string, req: Request) {
    const other = await this.prisma.user.findFirst({ where: { email, id: { not: userId } }, select: { id: true } });
    if (other) throw conflict('email_taken', 'این ایمیل قبلاً استفاده شده است');
    return this.otp.send(email, 'email', 'verify', contextOf(req));
  }

  async confirmEmail(userId: bigint, email: string, code: string, req: Request) {
    const ctx = contextOf(req);
    await this.security.guarded('otp_failed', email, ctx, () => this.otp.verify(email, 'verify', code));
    const before = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, emailVerifiedAt: true } });
    await this.prisma.user.update({ where: { id: userId }, data: { email, emailVerifiedAt: new Date(), updatedAt: new Date() } });
    await this.audit.log({ actorId: userId, action: 'user.email_verified', entityType: 'users', entityId: userId, details: { email } });
    if (before.email && before.email !== email) {
      await this.security.record('email_changed', ctx, { userId, target: before.email });
      // the old address hears about it: a stolen session can't quietly move the account
      if (before.emailVerifiedAt)
        await this.mail
          .send(
            before.email,
            'ایمیل حساب شما در IEEE تبریز تغییر کرد',
            `ایمیل حساب کاربری شما در سایت IEEE دانشگاه تبریز تغییر کرد.\nاگر این کار را خودتان نکرده‌اید، فوراً رمز عبورتان را عوض کنید و با ما تماس بگیرید.`,
          )
          .catch(() => undefined);
    }
    return { user: await this.me(userId) };
  }

  async requestPhoneChange(userId: bigint, phone: string, req: Request) {
    const other = await this.prisma.user.findFirst({ where: { phone, id: { not: userId } }, select: { id: true } });
    if (other) throw conflict('phone_taken', 'این شماره متعلق به حساب دیگری است');
    return this.otp.send(phone, 'sms', 'verify', contextOf(req));
  }

  async confirmPhoneChange(userId: bigint, phone: string, code: string, req: Request) {
    await this.security.guarded('otp_failed', phone, contextOf(req), () => this.otp.verify(phone, 'verify', code));
    const before = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { phone: true } });
    await this.prisma.user.update({ where: { id: userId }, data: { phone, phoneVerifiedAt: new Date(), updatedAt: new Date() } });
    await this.audit.log({ actorId: userId, action: 'user.phone_change', entityType: 'users', entityId: userId, details: { from: before.phone, to: phone } });
    await this.security.record('phone_changed', contextOf(req), { userId, target: before.phone, details: { to: phone } });
    // the old number hears about it: a stolen session can't quietly move the account to another phone
    await this.sms.notify(before.phone, 'شمارهٔ حساب شما در سایت IEEE دانشگاه تبریز عوض شد. اگر خودتان نبودید فوراً با انجمن تماس بگیرید.').catch(() => undefined);
    return { user: await this.me(userId) };
  }

  async refresh(token: string | undefined, req: Request, res: Response) {
    const r = token ? await this.tokens.rotate(token, req, res) : null;
    // lost a race against another tab of the same browser: keep the cookies (they're the other tab's fresh ones)
    if (r?.raced) throw conflict('refresh_raced', 'نشست هم‌اکنون در زبانهٔ دیگری تازه شد؛ دوباره امتحان کنید');
    if (r?.reused) {
      // an already-replaced refresh token came back: a copy of it exists somewhere → the session was revoked
      await this.security.record('refresh_reuse', contextOf(req), { userId: r.userId, details: { sessionId: r.sessionId.toString() } });
      await this.security.alertReuse(r.userId, contextOf(req));
    } else if (!r && token) await this.security.record('refresh_invalid', contextOf(req), { details: { hint: 'unknown, revoked or expired refresh token' } });
    if (!r || r.reused || !('accessToken' in r)) {
      this.tokens.clearCookies(res);
      throw unauthorized('session_expired', 'نشست شما تمام شده است؛ دوباره وارد شوید');
    }
    return { ok: true, csrfToken: this.tokens.csrfFor(r.sessionId) };
  }

  async logout(sessionId: bigint | undefined, res: Response) {
    if (sessionId) await this.prisma.authSession.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
    this.tokens.clearCookies(res);
    return { ok: true };
  }

  listSessions(userId: bigint) {
    return this.prisma.authSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userAgent: true, ip: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeSession(userId: bigint, id: bigint) {
    await this.prisma.authSession.updateMany({ where: { id, userId, revokedAt: null }, data: { revokedAt: new Date() } });
    return { ok: true };
  }

  async revokeOthers(userId: bigint, current: bigint) {
    const r = await this.prisma.authSession.updateMany({ where: { userId, revokedAt: null, id: { not: current } }, data: { revokedAt: new Date() } });
    return { revoked: r.count };
  }

  /** The object the frontend keeps as "current user". */
  csrfFor(sessionId: bigint) {
    return this.tokens.csrfFor(sessionId);
  }

  async me(userId: bigint) {
    const [u, access, membership] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { ...PUBLIC_USER, passwordHash: true, nationalCodeHash: true, foreignIdHash: true } }),
      this.rbac.access(userId),
      this.prisma.membership.findUnique({ where: { userId }, select: { status: true, reviewedAt: true } }),
    ]);
    const { passwordHash, nationalCodeHash, foreignIdHash, ...rest } = u;
    return { ...rest, hasPassword: !!passwordHash, hasIdentityNumber: !!(nationalCodeHash || foreignIdHash), roles: access.roles, permissions: access.permissions, membership };
  }
}
