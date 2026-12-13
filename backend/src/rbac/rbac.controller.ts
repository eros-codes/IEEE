import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { CreateRoleDto, GrantRoleDto, SetRolePermissionsDto, UpdateRoleDto } from './rbac.dto';
import { RbacService } from './rbac.service';

@ApiTags('admin · roles')
@Controller('admin')
export class RbacController {
  constructor(private rbac: RbacService) {}

  @Get('permissions')
  @RequirePermission('users.manage_roles')
  permissions() {
    return this.rbac.permissions();
  }

  @Get('roles')
  @RequirePermission('users.manage_roles')
  roles() {
    return this.rbac.roles();
  }

  @Post('roles')
  @RequirePermission('users.manage_roles')
  createRole(@CurrentUser() me: AuthUser, @Body() dto: CreateRoleDto) {
    return this.rbac.createRole(me, dto);
  }

  @Patch('roles/:id')
  @RequirePermission('users.manage_roles')
  updateRole(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: UpdateRoleDto) {
    return this.rbac.updateRole(me, id, dto);
  }

  @Delete('roles/:id')
  @RequirePermission('users.manage_roles')
  deleteRole(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.rbac.deleteRole(me, id);
  }

  /** Replaces the permission list of a role. super_admin's list is fixed (it always has everything). */
  @Put('roles/:id/permissions')
  @RequirePermission('users.manage_roles')
  setPermissions(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: SetRolePermissionsDto) {
    return this.rbac.setPermissions(me, id, dto);
  }

  @Get('users/:id/roles')
  @RequirePermission('users.manage_roles')
  userRoles(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.rbac.userRoles(id);
  }

  @Post('users/:id/roles')
  @RequirePermission('users.manage_roles')
  grant(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) userId: bigint, @Body() dto: GrantRoleDto) {
    return this.rbac.grant(me, userId, dto);
  }

  @Delete('users/:id/roles/:roleKey')
  @RequirePermission('users.manage_roles')
  revoke(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) userId: bigint, @Param('roleKey') roleKey: string) {
    return this.rbac.revoke(me, userId, roleKey);
  }
}
