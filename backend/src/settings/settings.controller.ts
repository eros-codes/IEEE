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
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsString() @MaxLength(20000) valueFa?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsString() @MaxLength(20000) valueEn?: string | null;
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
class LinkOrderDto {
  @ApiProperty({ type: [String], description: 'ids in display order' }) @IsArray() @ArrayMaxSize(500) @Matches(/^\d{1,19}$/, { each: true }) ids: string[];
}
class PatchLinkDto {
  @ApiPropertyOptional() @IsOptional() @Length(2, 200) titleFa?: string;
  @ApiPropertyOptional() @IsOptional() @Length(2, 200) titleEn?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_protocol: true, protocols: ['http', 'https'] }) @MaxLength(500) url?: string;
  @ApiPropertyOptional({ enum: LINK_GROUPS }) @IsOptional() @IsIn(LINK_GROUPS) linkGroup?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}

/** Settings only the panel reads (who gets mailed about new messages); never sent to the site. */
export const PRIVATE_SETTINGS = ['contact.notify_email'];

/** site_settings is a public key→value store (footer, contact info, certificate signer…). Never put secrets in it. */
@ApiTags('site settings & links')
@Controller()
export class SettingsController {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  @Public()
  @Get('settings')
  async all() {
    const rows = await this.prisma.siteSetting.findMany({ where: { settingKey: { notIn: PRIVATE_SETTINGS } }, orderBy: { settingKey: 'asc' } });
    return Object.fromEntries(rows.map((r) => [r.settingKey, { fa: r.valueFa, en: r.valueEn }]));
  }

  /** Everything, private keys included, with who changed each and when. */
  @Get('admin/settings')
  @RequirePermission('settings.manage')
  async adminAll() {
    const rows = await this.prisma.siteSetting.findMany({ orderBy: { settingKey: 'asc' }, include: { updatedBy2: { select: { firstNameFa: true, lastNameFa: true } } } });
    return Object.fromEntries(
      rows.map((r) => [
        r.settingKey,
        { fa: r.valueFa, en: r.valueEn, updatedAt: r.updatedAt, updatedBy: r.updatedBy2 ? `${r.updatedBy2.firstNameFa} ${r.updatedBy2.lastNameFa}` : null },
      ]),
    );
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
    return this.adminAll();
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
  async addLink(@CurrentUser() me: AuthUser, @Body() d: LinkDto) {
    const last = await this.prisma.usefulLink.aggregate({ where: { linkGroup: d.linkGroup ?? 'university' }, _max: { sortOrder: true } });
    const r = await this.prisma.usefulLink.create({ data: { ...d, sortOrder: d.sortOrder ?? (last._max.sortOrder ?? -1) + 1 } });
    await this.audit.log({ actorId: me.id, action: 'link.create', entityType: 'useful_links', entityId: r.id });
    return r;
  }

  @Put('admin/useful-links/order')
  @RequirePermission('settings.manage')
  async orderLinks(@Body() d: LinkOrderDto) {
    await this.prisma.$transaction(d.ids.map((id, i) => this.prisma.usefulLink.update({ where: { id: BigInt(id) }, data: { sortOrder: i } })));
    return { ok: true };
  }

  @Patch('admin/useful-links/:id')
  @RequirePermission('settings.manage')
  async editLink(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchLinkDto) {
    const r = await this.prisma.usefulLink.update({ where: { id }, data: d });
    await this.audit.log({ actorId: me.id, action: 'link.update', entityType: 'useful_links', entityId: id });
    return r;
  }

  @Delete('admin/useful-links/:id')
  @RequirePermission('settings.manage')
  async delLink(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    await this.prisma.usefulLink.delete({ where: { id } });
    await this.audit.log({ actorId: me.id, action: 'link.delete', entityType: 'useful_links', entityId: id });
    return { ok: true };
  }
}
