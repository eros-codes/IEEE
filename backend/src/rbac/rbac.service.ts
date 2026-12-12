import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import IORedis from 'ioredis';
import type { AuthUser } from '../auth/auth.types';
import { forbidden } from '../common/errors';
import { AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';

export interface Access {
  roles: string[];
  permissions: string[];
}

const CHANNEL = 'ieee:rbac:invalidate';

/**
 * Roles + permissions of a user (expired user_roles ignored), cached for 60s per process.
 * Every change through this API calls invalidate(). With REDIS_URL the invalidation is also published, so every
 * other instance of the API drops its copy at once — a removed role stops working everywhere immediately, not
 * up to a minute later on the other instances.
 */
@Injectable()
export class RbacService implements OnModuleDestroy {
  private readonly log = new Logger('Rbac');
  private cache = new Map<string, { at: number; v: Access }>();
  private readonly ttl = 60_000;
  private pub?: IORedis;
  private sub?: IORedis;

  constructor(
    private prisma: PrismaService,
    cfg: AppConfig,
  ) {
    const url = cfg.get('REDIS_URL');
    if (!url) return;
    this.pub = new IORedis(url, { maxRetriesPerRequest: 2, lazyConnect: false });
    this.sub = this.pub.duplicate();
    this.pub.on('error', (e) => this.log.warn(`redis (publish): ${e.message}`));
    this.sub.on('error', (e) => this.log.warn(`redis (subscribe): ${e.message}`));
    this.sub.subscribe(CHANNEL).catch((e: Error) => this.log.error(`can't subscribe to role changes: ${e.message}`));
    this.sub.on('message', (_ch: string, msg: string) => this.drop(msg === '*' ? undefined : msg));
  }

  async onModuleDestroy() {
    await this.sub?.quit().catch(() => undefined);
    await this.pub?.quit().catch(() => undefined);
  }

  async access(userId: bigint): Promise<Access> {
    const k = userId.toString();
    const hit = this.cache.get(k);
    if (hit && Date.now() - hit.at < this.ttl) return hit.v;
    const rows = await this.prisma.userRole.findMany({
      where: { userId, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      select: { role: { select: { roleKey: true, rolePermissions: { select: { permission: { select: { permKey: true } } } } } } },
    });
    const roles = rows.map((r) => r.role.roleKey).sort();
    const permissions = [...new Set(rows.flatMap((r) => r.role.rolePermissions.map((p) => p.permission.permKey)))].sort();
    const v = { roles, permissions };
    this.cache.set(k, { at: Date.now(), v });
    return v;
  }

  /**
   * Anti-escalation: someone with users.manage_roles but without super_admin can only hand out permissions they
   * hold themselves — in a role's permission list, by granting a role, or by inviting someone to a role.
   * Otherwise a "roles manager" could give themselves (or a friend) every permission there is.
   */
  assertCanHandOut(me: AuthUser, permKeys: string[]) {
    if (me.isSuperAdmin) return;
    const missing = permKeys.filter((k) => !me.permissions.includes(k));
    if (missing.length) throw forbidden('beyond_own_permissions', `نمی‌توانید دسترسی‌ای بدهید که خودتان ندارید (${missing.slice(0, 5).join('، ')})`);
  }

  /** The permissions a role carries (for assertCanHandOut). */
  async rolePermissionKeys(roleId: bigint) {
    const rows = await this.prisma.rolePermission.findMany({ where: { roleId }, select: { permission: { select: { permKey: true } } } });
    return rows.map((r) => r.permission.permKey);
  }

  /** Only a super admin may change the roles of a super admin. */
  async assertNotSuperAdminTarget(me: AuthUser, userId: bigint) {
    if (me.isSuperAdmin) return;
    if ((await this.access(userId)).roles.includes('super_admin')) throw forbidden('super_admin_only', 'فقط مدیر ارشد می‌تواند نقش‌های مدیر ارشد را تغییر دهد');
  }

  /** Forget cached access (one user, or everyone) here and on every other instance. */
  invalidate(userId?: bigint) {
    this.drop(userId?.toString());
    this.pub?.publish(CHANNEL, userId === undefined ? '*' : userId.toString()).catch((e: Error) => this.log.warn(`publishing a role change failed: ${e.message}`));
  }

  private drop(userId?: string) {
    if (userId === undefined) this.cache.clear();
    else this.cache.delete(userId);
  }
}
