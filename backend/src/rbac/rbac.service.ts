import { Injectable } from '@nestjs/common';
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

  invalidate(userId?: bigint) {
    if (userId === undefined) this.cache.clear();
    else this.cache.delete(userId.toString());
  }
}
