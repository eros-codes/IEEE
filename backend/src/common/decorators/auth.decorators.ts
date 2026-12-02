import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { AuthUser } from '../../auth/auth.types';

export const IS_PUBLIC = 'isPublic';
/** Route works without login. If a valid token is sent anyway, req.user is still filled. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const PERMISSIONS = 'permissions';
/** User needs ALL listed permissions (super_admin always passes). Ownership checks happen in the service. */
export const RequirePermission = (...perms: string[]) => SetMetadata(PERMISSIONS, perms);

export const PERMISSIONS_ANY = 'permissionsAny';
/** User needs at least ONE of the listed permissions — e.g. ('events.manage', 'events.manage_own'). */
export const RequireAnyPermission = (...perms: string[]) => SetMetadata(PERMISSIONS_ANY, perms);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser | undefined => {
  return ctx.switchToHttp().getRequest().user;
});
