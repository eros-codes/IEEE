import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import IORedis from 'ioredis';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { badRequest, forbidden, notFound } from '../common/errors';
import { AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRoleDto, GrantRoleDto, SetRolePermissionsDto, UpdateRoleDto } from './rbac.dto';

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
    private audit: AuditService,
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

  permissions() {
    return this.prisma.permission.findMany({ orderBy: [{ groupKey: 'asc' }, { permKey: 'asc' }] });
  }

  async roles() {
    const roles = await this.prisma.role.findMany({
      orderBy: { id: 'asc' },
      include: { rolePermissions: { select: { permission: { select: { permKey: true } } } }, _count: { select: { userRoles: true } } },
    });
    return roles.map(({ rolePermissions, _count, ...r }) => ({ ...r, permissions: rolePermissions.map((p) => p.permission.permKey).sort(), userCount: _count.userRoles }));
  }

  async createRole(me: AuthUser, dto: CreateRoleDto) {
    const r = await this.prisma.role.create({
      data: { roleKey: dto.roleKey, nameFa: dto.nameFa, nameEn: dto.nameEn ?? null, descriptionFa: dto.descriptionFa ?? null, isSystem: false },
    });
    await this.audit.log({ actorId: me.id, action: 'role.create', entityType: 'roles', entityId: r.id, details: { roleKey: r.roleKey } });
    return r;
  }

  async updateRole(me: AuthUser, id: bigint, dto: UpdateRoleDto) {
    const r = await this.prisma.role.update({ where: { id }, data: dto });
    await this.audit.log({ actorId: me.id, action: 'role.update', entityType: 'roles', entityId: id, details: { ...dto } });
    return r;
  }

  async deleteRole(me: AuthUser, id: bigint) {
    const r = await this.prisma.role.findUnique({ where: { id }, include: { _count: { select: { userRoles: true, staffInvites: true } } } });
    if (!r) throw notFound();
    if (r.isSystem) throw badRequest('system_role', 'نقش‌های سیستمی حذف نمی‌شوند');
    if (r._count.userRoles || r._count.staffInvites) throw badRequest('role_in_use', 'این نقش هنوز به کاربر یا دعوت‌نامه‌ای داده شده است');
    await this.prisma.$transaction([this.prisma.rolePermission.deleteMany({ where: { roleId: id } }), this.prisma.role.delete({ where: { id } })]);
    await this.audit.log({ actorId: me.id, action: 'role.delete', entityType: 'roles', entityId: id, details: { roleKey: r.roleKey } });
    this.invalidate();
    return { ok: true };
  }

  /** Replaces the permission list of a role. super_admin's list is fixed (it always has everything). */
  async setPermissions(me: AuthUser, id: bigint, dto: SetRolePermissionsDto) {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role) throw notFound();
    if (role.roleKey === 'super_admin') throw badRequest('super_admin_fixed', 'دسترسی‌های مدیر ارشد قابل تغییر نیست');
    const perms = await this.prisma.permission.findMany({ where: { permKey: { in: dto.permissions } } });
    const unknown = dto.permissions.filter((k) => !perms.some((p) => p.permKey === k));
    if (unknown.length) throw badRequest('unknown_permission', 'دسترسی ناشناخته', { unknown });
    // only permissions being added need to be held; removing ones you don't have is fine
    const before = await this.rolePermissionKeys(id);
    this.assertCanHandOut(
      me,
      dto.permissions.filter((k) => !before.includes(k)),
    );
    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId: id } }),
      this.prisma.rolePermission.createMany({ data: perms.map((p) => ({ roleId: id, permissionId: p.id })) }),
    ]);
    await this.audit.log({ actorId: me.id, action: 'role.set_permissions', entityType: 'roles', entityId: id, details: { permissions: dto.permissions } });
    this.invalidate();
    return { ok: true };
  }

  userRoles(id: bigint) {
    return this.prisma.userRole.findMany({
      where: { userId: id },
      include: { role: true, grantedBy2: { select: { id: true, firstNameFa: true, lastNameFa: true } } },
      orderBy: { grantedAt: 'asc' },
    });
  }

  async grant(me: AuthUser, userId: bigint, dto: GrantRoleDto) {
    const role = await this.prisma.role.findUnique({ where: { roleKey: dto.roleKey } });
    if (!role) throw badRequest('unknown_role', 'نقش ناشناخته');
    if (role.roleKey === 'super_admin' && !me.isSuperAdmin) throw forbidden('super_admin_only', 'فقط مدیر ارشد می‌تواند این نقش را بدهد');
    if (dto.expiresAt && dto.expiresAt <= new Date()) throw badRequest('bad_expiry', 'تاریخ پایان باید در آینده باشد');
    await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true } });
    this.assertCanHandOut(me, await this.rolePermissionKeys(role.id));
    await this.assertNotSuperAdminTarget(me, userId);
    const ur = await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } },
      create: { userId, roleId: role.id, grantedBy: me.id, expiresAt: dto.expiresAt ?? null },
      update: { grantedBy: me.id, grantedAt: new Date(), expiresAt: dto.expiresAt ?? null },
    });
    await this.audit.log({
      actorId: me.id,
      action: 'role.grant',
      entityType: 'user_roles',
      entityId: ur.id,
      details: { userId: userId.toString(), roleKey: role.roleKey, expiresAt: dto.expiresAt ?? null },
    });
    this.invalidate(userId);
    return ur;
  }

  async revoke(me: AuthUser, userId: bigint, roleKey: string) {
    const role = await this.prisma.role.findUnique({ where: { roleKey } });
    if (!role) throw notFound();
    await this.assertNotSuperAdminTarget(me, userId);
    if (roleKey === 'super_admin') {
      if (!me.isSuperAdmin) throw forbidden('super_admin_only', 'فقط مدیر ارشد می‌تواند این نقش را بگیرد');
      const left = await this.prisma.userRole.count({ where: { roleId: role.id, userId: { not: userId }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } });
      if (left === 0) throw badRequest('last_super_admin', 'حداقل یک مدیر ارشد باید باقی بماند');
    }
    const r = await this.prisma.userRole.deleteMany({ where: { userId, roleId: role.id } });
    if (!r.count) throw notFound();
    await this.audit.log({ actorId: me.id, action: 'role.revoke', entityType: 'user_roles', details: { userId: userId.toString(), roleKey } });
    this.invalidate(userId);
    return { ok: true };
  }
}
