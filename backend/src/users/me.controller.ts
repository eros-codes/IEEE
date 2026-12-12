import { Body, Controller, Delete, Get, Patch, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService, UPLOAD_KINDS, uploadLimits } from '../storage/storage.service';
import { EducationDto, ResidenceDto, UpdateProfileDto } from './users.dto';
import { ProfileService } from './profile.service';

@ApiTags('me · profile')
@Controller('me')
export class MeController {
  constructor(
    private profile: ProfileService,
    private prisma: PrismaService,
    private storage: StorageService,
  ) {}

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
  async avatar(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File) {
    const stored = await this.storage.upload('avatar', file);
    const before = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { avatarUrl: true } });
    await this.prisma.user.update({ where: { id: u.id }, data: { avatarUrl: stored.url, updatedAt: new Date() } });
    const old = this.storage.keyFromUrl(before.avatarUrl);
    if (old) await this.storage.remove(old).catch(() => undefined);
    return { avatarUrl: stored.url };
  }

  @Delete('avatar')
  async removeAvatar(@CurrentUser() u: AuthUser) {
    const before = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { avatarUrl: true } });
    await this.prisma.user.update({ where: { id: u.id }, data: { avatarUrl: null, updatedAt: new Date() } });
    const old = this.storage.keyFromUrl(before.avatarUrl);
    if (old) await this.storage.remove(old).catch(() => undefined);
    return { avatarUrl: null };
  }
}
