import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { forbidden } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';

export interface Access {
  roles: string[];
  permissions: string[];
}

/**
 * Roles + permissions of a user (expired user_roles ignored), cached for 60s.
 * Every change through this API calls invalidate(); a second app instance would see it within 60s.
 */
@Injectable()
export class RbacService {
  private cache = new Map<string, { at: number; v: Access }>();
  private readonly ttl = 60_000;
  constructor(private prisma: PrismaService) {}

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

  invalidate(userId?: bigint) {
    if (userId === undefined) this.cache.clear();
    else this.cache.delete(userId.toString());
  }
}
