import { Body, Controller, Delete, Get, Patch, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../common/decorators/auth.decorators';
import { UPLOAD_KINDS, uploadLimits } from '../storage/storage.service';
import { EducationDto, ResidenceDto, UpdateProfileDto } from './users.dto';
import { ProfileService } from './profile.service';

@ApiTags('me · profile')
@Controller('me')
export class MeController {
  constructor(private profile: ProfileService) {}

  @Get('profile')
  get(@CurrentUser() u: AuthUser) {
    return this.profile.get(u.id);
  }

  @Patch('profile')
  update(@CurrentUser() u: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.profile.update(u.id, dto);
  }

  @Put('education')
  education(@CurrentUser() u: AuthUser, @Body() dto: EducationDto) {
    return this.profile.setEducation(u.id, dto);
  }

  @Put('residence')
  residence(@CurrentUser() u: AuthUser, @Body() dto: ResidenceDto) {
    return this.profile.setResidence(u.id, dto);
  }

  @Post('avatar')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: uploadLimits(UPLOAD_KINDS.avatar.maxBytes) }))
  avatar(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File) {
    return this.profile.setAvatar(u.id, file);
  }

  @Delete('avatar')
  removeAvatar(@CurrentUser() u: AuthUser) {
    return this.profile.removeAvatar(u.id);
  }
}
