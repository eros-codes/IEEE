import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequirePermission } from '../common/decorators/auth.decorators';
import { badRequest, forbidden, notFound } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRoleDto, GrantRoleDto, SetRolePermissionsDto, UpdateRoleDto } from './rbac.dto';
import { RbacService } from './rbac.service';

@ApiTags('admin · roles')
@Controller('admin')
export class RbacController {
  constructor(
    private prisma: PrismaService,
    private rbac: RbacService,
    private audit: AuditService,
  ) {}

  @Get('permissions')
  @RequirePermission('users.manage_roles')
  permissions() {
    return this.prisma.permission.findMany({ orderBy: [{ groupKey: 'asc' }, { permKey: 'asc' }] });
  }

  @Get('roles')
  @RequirePermission('users.manage_roles')
  async roles() {
    const roles = await this.prisma.role.findMany({
      orderBy: { id: 'asc' },
      include: { rolePermissions: { select: { permission: { select: { permKey: true } } } }, _count: { select: { userRoles: true } } },
    });
    return roles.map(({ rolePermissions, _count, ...r }) => ({ ...r, permissions: rolePermissions.map((p) => p.permission.permKey).sort(), userCount: _count.userRoles }));
  }

  @Post('roles')
  @RequirePermission('users.manage_roles')
  async createRole(@CurrentUser() me: AuthUser, @Body() dto: CreateRoleDto) {
    const r = await this.prisma.role.create({
      data: { roleKey: dto.roleKey, nameFa: dto.nameFa, nameEn: dto.nameEn ?? null, descriptionFa: dto.descriptionFa ?? null, isSystem: false },
    });
    await this.audit.log({ actorId: me.id, action: 'role.create', entityType: 'roles', entityId: r.id, details: { roleKey: r.roleKey } });
    return r;
  }

  @Patch('roles/:id')
  @RequirePermission('users.manage_roles')
  async updateRole(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: UpdateRoleDto) {
    const r = await this.prisma.role.update({ where: { id }, data: dto });
    await this.audit.log({ actorId: me.id, action: 'role.update', entityType: 'roles', entityId: id, details: { ...dto } });
    return r;
  }

  @Delete('roles/:id')
  @RequirePermission('users.manage_roles')
  async deleteRole(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    const r = await this.prisma.role.findUnique({ where: { id }, include: { _count: { select: { userRoles: true, staffInvites: true } } } });
    if (!r) throw notFound();
    if (r.isSystem) throw badRequest('system_role', 'نقش‌های سیستمی حذف نمی‌شوند');
    if (r._count.userRoles || r._count.staffInvites) throw badRequest('role_in_use', 'این نقش هنوز به کاربر یا دعوت‌نامه‌ای داده شده است');
    await this.prisma.$transaction([this.prisma.rolePermission.deleteMany({ where: { roleId: id } }), this.prisma.role.delete({ where: { id } })]);
    await this.audit.log({ actorId: me.id, action: 'role.delete', entityType: 'roles', entityId: id, details: { roleKey: r.roleKey } });
    this.rbac.invalidate();
    return { ok: true };
  }

  /** Replaces the permission list of a role. super_admin's list is fixed (it always has everything). */
  @Put('roles/:id/permissions')
  @RequirePermission('users.manage_roles')
  async setPermissions(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: SetRolePermissionsDto) {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role) throw notFound();
    if (role.roleKey === 'super_admin') throw badRequest('super_admin_fixed', 'دسترسی‌های مدیر ارشد قابل تغییر نیست');
    const perms = await this.prisma.permission.findMany({ where: { permKey: { in: dto.permissions } } });
    const unknown = dto.permissions.filter((k) => !perms.some((p) => p.permKey === k));
    if (unknown.length) throw badRequest('unknown_permission', 'دسترسی ناشناخته', { unknown });
    // only permissions being added need to be held; removing ones you don't have is fine
    const before = await this.rbac.rolePermissionKeys(id);
    this.rbac.assertCanHandOut(
      me,
      dto.permissions.filter((k) => !before.includes(k)),
    );
    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId: id } }),
      this.prisma.rolePermission.createMany({ data: perms.map((p) => ({ roleId: id, permissionId: p.id })) }),
    ]);
    await this.audit.log({ actorId: me.id, action: 'role.set_permissions', entityType: 'roles', entityId: id, details: { permissions: dto.permissions } });
    this.rbac.invalidate();
    return { ok: true };
  }

  @Get('users/:id/roles')
  @RequirePermission('users.manage_roles')
  userRoles(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.prisma.userRole.findMany({
      where: { userId: id },
      include: { role: true, grantedBy2: { select: { id: true, firstNameFa: true, lastNameFa: true } } },
      orderBy: { grantedAt: 'asc' },
    });
  }

  @Post('users/:id/roles')
  @RequirePermission('users.manage_roles')
  async grant(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) userId: bigint, @Body() dto: GrantRoleDto) {
    const role = await this.prisma.role.findUnique({ where: { roleKey: dto.roleKey } });
    if (!role) throw badRequest('unknown_role', 'نقش ناشناخته');
    if (role.roleKey === 'super_admin' && !me.isSuperAdmin) throw forbidden('super_admin_only', 'فقط مدیر ارشد می‌تواند این نقش را بدهد');
    if (dto.expiresAt && dto.expiresAt <= new Date()) throw badRequest('bad_expiry', 'تاریخ پایان باید در آینده باشد');
    await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true } });
    this.rbac.assertCanHandOut(me, await this.rbac.rolePermissionKeys(role.id));
    await this.rbac.assertNotSuperAdminTarget(me, userId);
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
    this.rbac.invalidate(userId);
    return ur;
  }

  @Delete('users/:id/roles/:roleKey')
  @RequirePermission('users.manage_roles')
  async revoke(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) userId: bigint, @Param('roleKey') roleKey: string) {
    const role = await this.prisma.role.findUnique({ where: { roleKey } });
    if (!role) throw notFound();
    await this.rbac.assertNotSuperAdminTarget(me, userId);
    if (roleKey === 'super_admin') {
      if (!me.isSuperAdmin) throw forbidden('super_admin_only', 'فقط مدیر ارشد می‌تواند این نقش را بگیرد');
      const left = await this.prisma.userRole.count({ where: { roleId: role.id, userId: { not: userId }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } });
      if (left === 0) throw badRequest('last_super_admin', 'حداقل یک مدیر ارشد باید باقی بماند');
    }
    const r = await this.prisma.userRole.deleteMany({ where: { userId, roleId: role.id } });
    if (!r.count) throw notFound();
    await this.audit.log({ actorId: me.id, action: 'role.revoke', entityType: 'user_roles', details: { userId: userId.toString(), roleKey } });
    this.rbac.invalidate(userId);
    return { ok: true };
  }
}
