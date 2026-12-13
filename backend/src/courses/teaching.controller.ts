import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequireAnyPermission } from '../common/decorators/auth.decorators';
import { MySpeakerDto } from './teaching.dto';
import { TEACHERS, TeachingService } from './teaching.service';

/**
 * The instructor panel on the site: one call for the dashboard (my courses with their numbers, latest student
 * activity) and the instructor's own public profile. Course editing, exams, students and earnings use the
 * existing /admin/courses/* and /me/earnings endpoints, which already limit an instructor to their own courses.
 */
@ApiTags('teaching')
@Controller('me')
export class TeachingController {
  constructor(private teaching: TeachingService) {}

  @RequireAnyPermission(...TEACHERS) @Get('teaching') summary(@CurrentUser() u: AuthUser) {
    return this.teaching.summary(u);
  }

  @RequireAnyPermission(...TEACHERS) @Get('speaker') speaker(@CurrentUser() u: AuthUser) {
    return this.teaching.speaker(u);
  }

  /** The instructor edits their own public profile (shown on course and event pages). */
  @RequireAnyPermission(...TEACHERS) @Put('speaker') saveSpeaker(@CurrentUser() u: AuthUser, @Body() d: MySpeakerDto) {
    return this.teaching.saveSpeaker(u, d);
  }
}
