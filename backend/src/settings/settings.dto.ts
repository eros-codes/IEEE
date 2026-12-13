import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUrl, Length, Matches, MaxLength, Min, ValidateNested } from 'class-validator';
export const LINK_GROUPS = ['university', 'ieee', 'other'] as const;
export class SettingItem {
  @ApiProperty({ example: 'contact.email' }) @Matches(/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*$/, { message: 'کلید تنظیم معتبر نیست' }) @MaxLength(100) key: string;
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsString() @MaxLength(20000) valueFa?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsString() @MaxLength(20000) valueEn?: string | null;
}
export class PutSettingsDto {
  @ApiProperty({ type: [SettingItem] }) @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => SettingItem) items: SettingItem[];
}
export class LinkDto {
  @ApiProperty() @Length(2, 200) titleFa: string;
  @ApiPropertyOptional() @IsOptional() @Length(2, 200) titleEn?: string;
  @ApiProperty() @IsUrl({ require_protocol: true, protocols: ['http', 'https'] }, { message: 'نشانی باید با http یا https شروع شود' }) @MaxLength(500) url: string;
  @ApiPropertyOptional({ enum: LINK_GROUPS }) @IsOptional() @IsIn(LINK_GROUPS) linkGroup?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}
export class LinkOrderDto {
  @ApiProperty({ type: [String], description: 'ids in display order' }) @IsArray() @ArrayMaxSize(500) @Matches(/^\d{1,19}$/, { each: true }) ids: string[];
}
export class PatchLinkDto {
  @ApiPropertyOptional() @IsOptional() @Length(2, 200) titleFa?: string;
  @ApiPropertyOptional() @IsOptional() @Length(2, 200) titleEn?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_protocol: true, protocols: ['http', 'https'] }) @MaxLength(500) url?: string;
  @ApiPropertyOptional({ enum: LINK_GROUPS }) @IsOptional() @IsIn(LINK_GROUPS) linkGroup?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}
