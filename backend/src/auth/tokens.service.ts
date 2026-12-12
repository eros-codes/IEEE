import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request, Response } from 'express';
import { AppConfig } from '../config/app-config';
import { hmac, randomToken } from '../common/utils/crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AccessPayload } from './auth.types';

export const REFRESH_PATH = '/api/auth';
export const CSRF_HEADER = 'x-csrf-token';
/** An old refresh token seen again within this time is a race between tabs, not theft. */
export const REUSE_GRACE_MS = 30_000;

export type RotateResult =
  | { reused?: false; raced?: false; accessToken: string; userId: bigint; sessionId: bigint }
  | { reused: true; raced?: false; userId: bigint; sessionId: bigint }
  | { raced: true; reused?: false; userId: bigint; sessionId: bigint };

/**
 * Cookie names. With COOKIE_SECURE (production) they get the browser-enforced prefixes:
 * __Host- (Secure, Path=/, no Domain: can't be planted by a sibling subdomain) or, when COOKIE_DOMAIN is set,
 * __Secure-. Plain names in development so http://localhost works.
 */
export function cookieNames(secure: boolean, domain?: string) {
  const host = secure ? (domain ? '__Secure-' : '__Host-') : '';
  return { access: `${host}access_token`, refresh: `${secure ? '__Secure-' : ''}refresh_token`, csrf: `${host}csrf_token` };
}

/**
 * Access token: JWT (15 min) in an httpOnly cookie, or `Authorization: Bearer` for Swagger/mobile.
 * Refresh token: random string (30 days) in an httpOnly cookie limited to /api/auth; only its HMAC
 * is stored in auth_sessions. Each refresh rotates the token in place (same session row).
 */
@Injectable()
export class TokensService {
  readonly names: ReturnType<typeof cookieNames>;
  constructor(
    private jwt: JwtService,
    private cfg: AppConfig,
    private prisma: PrismaService,
  ) {
    this.names = cookieNames(cfg.get('COOKIE_SECURE'), cfg.get('COOKIE_DOMAIN') || undefined);
  }

  /**
   * CSRF token of a session: HMAC of its id, so nothing extra is stored and it survives refreshes.
   * The site gets it from login / refresh / GET /auth/me (or the readable csrf cookie) and sends it as X-CSRF-Token.
   */
  csrfFor(sessionId: bigint) {
    return hmac(this.cfg.get('OTP_SECRET'), `csrf:${sessionId}`).slice(0, 43);
  }

  hashRefresh(token: string) {
    return hmac(this.cfg.get('OTP_SECRET'), `refresh:${token}`);
  }

  signAccess(userId: bigint, sessionId: bigint) {
    const p: AccessPayload = { sub: userId.toString(), sid: sessionId.toString(), typ: 'access' };
    return this.jwt.sign(p, { secret: this.cfg.get('JWT_ACCESS_SECRET'), expiresIn: `${this.cfg.get('ACCESS_TOKEN_TTL_MIN')}m`, algorithm: 'HS256' });
  }

  verifyAccess(token: string): AccessPayload | null {
    try {
      const p = this.jwt.verify<AccessPayload>(token, { secret: this.cfg.get('JWT_ACCESS_SECRET'), algorithms: ['HS256'] });
      return p.typ === 'access' ? p : null;
    } catch {
      return null;
    }
  }

  signSignup(phone: string) {
    return this.jwt.sign({ phone, typ: 'signup' }, { secret: this.cfg.get('JWT_SIGNUP_SECRET'), expiresIn: '20m', algorithm: 'HS256' });
  }
  verifySignup(token: string): string | null {
    try {
      const p = this.jwt.verify<{ phone: string; typ: string }>(token, { secret: this.cfg.get('JWT_SIGNUP_SECRET'), algorithms: ['HS256'] });
      return p.typ === 'signup' ? p.phone : null;
    } catch {
      return null;
    }
  }

  private refreshExpiry() {
    return new Date(Date.now() + this.cfg.get('REFRESH_TOKEN_TTL_DAYS') * 86_400_000);
  }

  /** New login: creates an auth_sessions row and sets both cookies. */
  async startSession(userId: bigint, req: Request, res: Response) {
    const refresh = randomToken(32);
    const s = await this.prisma.authSession.create({
      data: {
        userId,
        refreshTokenHash: this.hashRefresh(refresh),
        userAgent: req.headers['user-agent']?.slice(0, 500) ?? null,
        ip: clientIp(req),
        expiresAt: this.refreshExpiry(),
      },
    });
    await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
    const access = this.signAccess(userId, s.id);
    this.setCookies(res, access, refresh, s.id);
    return { accessToken: access, sessionId: s.id };
  }

  /**
   * Returns null if the refresh token is unknown, revoked or expired.
   * Reuse detection: every rotation remembers the token it replaced. If that old token comes back later than
   * REUSE_GRACE_MS (two tabs refreshing at the same moment is normal), someone else holds a copy of it, so the
   * whole session is revoked: both the thief and the real user have to log in again, and only the real user can.
   */
  async rotate(refresh: string, req: Request, res: Response): Promise<RotateResult | null> {
    const hash = this.hashRefresh(refresh);
    const s = await this.prisma.authSession.findUnique({ where: { refreshTokenHash: hash }, include: { user: { select: { isActive: true } } } });
    if (!s) {
      const old = await this.prisma.authSession.findFirst({ where: { prevRefreshTokenHash: hash, revokedAt: null }, select: { id: true, userId: true, rotatedAt: true } });
      if (!old) return null;
      // two tabs refreshing at the same moment: the other one already rotated. Not theft — this tab should just
      // retry with the cookie the other tab received (the browser shares it)
      if (old.rotatedAt && Date.now() - old.rotatedAt.getTime() <= REUSE_GRACE_MS) return { raced: true, sessionId: old.id, userId: old.userId };
      await this.prisma.authSession.updateMany({ where: { id: old.id, revokedAt: null }, data: { revokedAt: new Date() } });
      return { reused: true, sessionId: old.id, userId: old.userId };
    }
    if (s.revokedAt || s.expiresAt < new Date() || !s.user.isActive) return null;
    const next = randomToken(32);
    const updated = await this.prisma.authSession.updateMany({
      where: { id: s.id, refreshTokenHash: s.refreshTokenHash, revokedAt: null },
      data: {
        refreshTokenHash: this.hashRefresh(next),
        prevRefreshTokenHash: s.refreshTokenHash,
        rotatedAt: new Date(),
        expiresAt: this.refreshExpiry(),
        ip: clientIp(req),
        userAgent: req.headers['user-agent']?.slice(0, 500) ?? s.userAgent,
      },
    });
    if (updated.count !== 1) return null; // a parallel refresh won
    const access = this.signAccess(s.userId, s.id);
    this.setCookies(res, access, next, s.id);
    return { accessToken: access, userId: s.userId, sessionId: s.id };
  }

  private base() {
    const secure = this.cfg.get('COOKIE_SECURE');
    // __Host- cookies must not carry a Domain
    return { secure, domain: this.names.access.startsWith('__Host-') ? undefined : this.cfg.get('COOKIE_DOMAIN') || undefined };
  }

  setCookies(res: Response, access: string, refresh: string, sessionId: bigint) {
    const b = this.base();
    const days = this.cfg.get('REFRESH_TOKEN_TTL_DAYS') * 86_400_000;
    res.cookie(this.names.access, access, { ...b, httpOnly: true, sameSite: 'lax', path: '/', maxAge: this.cfg.get('ACCESS_TOKEN_TTL_MIN') * 60_000 });
    // only ever sent to /api/auth, and never on cross-site requests
    res.cookie(this.names.refresh, refresh, { ...b, domain: this.cfg.get('COOKIE_DOMAIN') || undefined, httpOnly: true, sameSite: 'strict', path: REFRESH_PATH, maxAge: days });
    // readable by the site's JS on purpose (double-submit); useless to another site, which can't read it
    res.cookie(this.names.csrf, this.csrfFor(sessionId), { ...b, httpOnly: false, sameSite: 'strict', path: '/', maxAge: days });
  }

  clearCookies(res: Response) {
    const b = this.base();
    res.clearCookie(this.names.access, { ...b, httpOnly: true, sameSite: 'lax', path: '/' });
    res.clearCookie(this.names.refresh, { ...b, domain: this.cfg.get('COOKIE_DOMAIN') || undefined, httpOnly: true, sameSite: 'strict', path: REFRESH_PATH });
    res.clearCookie(this.names.csrf, { ...b, httpOnly: false, sameSite: 'strict', path: '/' });
  }
}

export function clientIp(req: Request): string | null {
  return (req.ip ?? req.socket?.remoteAddress ?? '').slice(0, 45) || null;
}
