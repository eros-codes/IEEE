import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { AdminUsersService } from './admin-users.service';
import { AdminUsersQuery, EducationDto, SetActiveDto } from './users.dto';

@ApiTags('admin · users')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private adminUsers: AdminUsersService) {}

  @Get()
  @RequirePermission('members.view')
  list(@Query() q: AdminUsersQuery) {
    return this.adminUsers.list(q);
  }

  @Get(':id')
  @RequirePermission('members.view')
  one(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminUsers.one(id);
  }

  /** Correct a member's education (fixed for them once their membership is approved). */
  @Put(':id/education')
  @RequirePermission('members.review')
  education(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: EducationDto) {
    return this.adminUsers.setEducation(me, id, dto);
  }

  /** Deactivating signs the user out everywhere. */
  @Patch(':id/active')
  @RequirePermission('users.manage_roles')
  setActive(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() dto: SetActiveDto) {
    return this.adminUsers.setActive(me, id, dto);
  }

  /** Deletes what identifies the user, at their request (payments, certificates and statistics stay). Can't be undone. */
  @Post(':id/anonymize')
  @HttpCode(200)
  @RequirePermission('users.manage_roles')
  anonymize(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminUsers.anonymize(me, id);
  }
}
