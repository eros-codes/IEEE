import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { AuthUser } from '../../auth/auth.types';
import { CSRF_HEADER, TokensService } from '../../auth/tokens.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RbacService } from '../../rbac/rbac.service';
import { contextOf, SecurityService } from '../../security/security.service';
import { safeEqualHex } from '../utils/crypto';
import { isAdminPath } from '../utils/path';
import { forbidden, unauthorized } from '../errors';
import { IS_PUBLIC, PERMISSIONS, PERMISSIONS_ANY } from '../decorators/auth.decorators';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Global guard. Every route needs login unless marked @Public().
 * The session row is checked on every request, so logout / "sign out other devices" works instantly.
 * CSRF: a state-changing request authenticated by the cookie must carry X-CSRF-Token (= HMAC of the session id).
 * Bearer requests don't need it: another site can't make the browser attach an Authorization header.
 * /api/admin/* additionally requires at least one role, so a route that forgot its permission decorator still
 * isn't open to ordinary members.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private tokens: TokensService,
    private prisma: PrismaService,
    private rbac: RbacService,
    private security: SecurityService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const meta = <T>(key: string) => this.reflector.getAllAndOverride<T>(key, [ctx.getHandler(), ctx.getClass()]);
    const isPublic = meta<boolean>(IS_PUBLIC);

    const r = await this.resolve(req);
    if (r && r.viaCookie && !SAFE_METHODS.has(req.method)) {
      const sent = req.headers[CSRF_HEADER];
      const expected = this.tokens.csrfFor(r.user.sessionId);
      if (typeof sent !== 'string' || sent.length !== expected.length || !safeEqualHex(Buffer.from(sent).toString('hex'), Buffer.from(expected).toString('hex'))) {
        await this.security.record('csrf_failed', contextOf(req), { userId: r.user.id, details: { method: req.method, hadHeader: typeof sent === 'string' } });
        throw forbidden('csrf_failed', 'درخواست تأیید نشد؛ صفحه را تازه کنید و دوباره امتحان کنید');
      }
    }
    if (r) req.user = r.user;
    if (isPublic) return true;
    if (!r) throw unauthorized();
    const user = r.user;

    const all = meta<string[]>(PERMISSIONS) ?? [];
    const any = meta<string[]>(PERMISSIONS_ANY) ?? [];
    if (user.isSuperAdmin) return true;
    // blanket rule: /api/admin/* is for staff (someone with a role), whatever the route's own decorators say
    const adminPath = isAdminPath(req);
    if ((adminPath && !user.roles.length) || all.some((p) => !user.permissions.includes(p)) || (any.length && !any.some((p) => user.permissions.includes(p)))) {
      // someone poking at admin routes is worth knowing about
      await this.security.record('forbidden', contextOf(req), { userId: user.id, details: { method: req.method, needs: all.length ? all : any } });
      throw forbidden();
    }
    return true;
  }

  private async resolve(req: Request): Promise<{ user: AuthUser; viaCookie: boolean } | null> {
    const header = req.headers.authorization;
    const bearer = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    const token = bearer ?? (req.cookies?.[this.tokens.names.access] as string | undefined);
    if (!token) return null;
    const p = this.tokens.verifyAccess(token);
    if (!p) return null;
    const s = await this.prisma.authSession.findUnique({
      where: { id: BigInt(p.sid) },
      select: { userId: true, revokedAt: true, expiresAt: true, user: { select: { isActive: true } } },
    });
    if (!s || s.revokedAt || s.expiresAt < new Date() || !s.user.isActive || s.userId.toString() !== p.sub) return null;
    const a = await this.rbac.access(s.userId);
    return { user: { id: s.userId, sessionId: BigInt(p.sid), roles: a.roles, permissions: a.permissions, isSuperAdmin: a.roles.includes('super_admin') }, viaCookie: !bearer };
  }
}
