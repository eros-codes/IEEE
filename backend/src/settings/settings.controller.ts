import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUrl, Length, Matches, MaxLength, Min, ValidateNested } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { PrismaService } from '../prisma/prisma.service';

class SettingItem {
  @ApiProperty({ example: 'contact.email' }) @Matches(/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*$/, { message: 'کلید تنظیم معتبر نیست' }) @MaxLength(100) key: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(20000) valueFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(20000) valueEn?: string | null;
}
class PutSettingsDto {
  @ApiProperty({ type: [SettingItem] }) @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => SettingItem) items: SettingItem[];
}
const LINK_GROUPS = ['university', 'ieee', 'other'] as const;
class LinkDto {
  @ApiProperty() @Length(2, 200) titleFa: string;
  @ApiPropertyOptional() @IsOptional() @Length(2, 200) titleEn?: string;
  @ApiProperty() @IsUrl({ require_protocol: true, protocols: ['http', 'https'] }, { message: 'نشانی باید با http یا https شروع شود' }) @MaxLength(500) url: string;
  @ApiPropertyOptional({ enum: LINK_GROUPS }) @IsOptional() @IsIn(LINK_GROUPS) linkGroup?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}
class PatchLinkDto {
  @ApiPropertyOptional() @IsOptional() @Length(2, 200) titleFa?: string;
  @ApiPropertyOptional() @IsOptional() @Length(2, 200) titleEn?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_protocol: true, protocols: ['http', 'https'] }) @MaxLength(500) url?: string;
  @ApiPropertyOptional({ enum: LINK_GROUPS }) @IsOptional() @IsIn(LINK_GROUPS) linkGroup?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}

/** site_settings is a public key→value store (footer, contact info, certificate signer…). Never put secrets in it. */
@ApiTags('site settings & links')
@Controller()
export class SettingsController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  @Public()
  @Get('settings')
  async all() {
    const rows = await this.prisma.siteSetting.findMany({ orderBy: { settingKey: 'asc' } });
    return Object.fromEntries(rows.map((r) => [r.settingKey, { fa: r.valueFa, en: r.valueEn }]));
  }

  @Put('admin/settings')
  @RequirePermission('settings.manage')
  async put(@CurrentUser() me: AuthUser, @Body() dto: PutSettingsDto) {
    await this.prisma.$transaction(
      dto.items.map((i) =>
        this.prisma.siteSetting.upsert({
          where: { settingKey: i.key },
          create: { settingKey: i.key, valueFa: i.valueFa ?? null, valueEn: i.valueEn ?? null, updatedBy: me.id },
          update: { valueFa: i.valueFa ?? null, valueEn: i.valueEn ?? null, updatedBy: me.id, updatedAt: new Date() },
        }),
      ),
    );
    await this.audit.log({ actorId: me.id, action: 'settings.update', entityType: 'site_settings', details: { keys: dto.items.map((i) => i.key) } });
    return this.all();
  }

  @Delete('admin/settings/:key')
  @RequirePermission('settings.manage')
  async remove(@CurrentUser() me: AuthUser, @Param('key') key: string) {
    await this.prisma.siteSetting.delete({ where: { settingKey: key } });
    await this.audit.log({ actorId: me.id, action: 'settings.delete', entityType: 'site_settings', details: { key } });
    return { ok: true };
  }

  @Public()
  @Get('useful-links')
  links() {
    return this.prisma.usefulLink.findMany({ orderBy: [{ linkGroup: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }] });
  }

  @Post('admin/useful-links')
  @RequirePermission('settings.manage')
  addLink(@Body() d: LinkDto) {
    return this.prisma.usefulLink.create({ data: d });
  }

  @Patch('admin/useful-links/:id')
  @RequirePermission('settings.manage')
  editLink(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchLinkDto) {
    return this.prisma.usefulLink.update({ where: { id }, data: d });
  }

  @Delete('admin/useful-links/:id')
  @RequirePermission('settings.manage')
  async delLink(@Param('id', ParseBigIntPipe) id: bigint) {
    await this.prisma.usefulLink.delete({ where: { id } });
    return { ok: true };
  }
}
