import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsDate, IsIn, IsInt, IsObject, IsOptional, Max, Min } from 'class-validator';
import { BigIntField } from '../common/dto/common.dto';
import { OptSlug, OptText, OptUrl, ReqUrl, Text } from '../common/dto/fields';
export const STATUS = ['draft', 'published'] as const;
export const LINK_KEYS = ['castbox', 'spotify', 'apple', 'telegram', 'instagram', 'youtube', 'aparat', 'website'];
export class PublicationDto {
  @ApiProperty({ enum: ['magazine', 'podcast'] }) @IsIn(['magazine', 'podcast']) pubType: 'magazine' | 'podcast';
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty() @Text(2, 200) nameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) nameEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() coverUrl?: string | null;
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: { type: 'string' },
    nullable: true,
    example: { castbox: 'https://…', telegram: 'https://t.me/…' },
    description: `keys: ${LINK_KEYS.join(', ')}`,
  })
  @IsOptional()
  @IsObject()
  externalLinks?: Record<string, string> | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}
export class IssueDto {
  @ApiProperty({ type: String }) @BigIntField() publicationId: bigint;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(100000) issueNumber: number;
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty() @Text(2, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() coverUrl?: string | null;
  @ApiProperty({ description: 'from POST /admin/uploads/pdf' }) @ReqUrl() pdfUrl: string;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageCount?: number | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date' }) @IsOptional() @Type(() => Date) @IsDate() publishedAt?: Date | null;
  @ApiPropertyOptional({ enum: STATUS }) @IsOptional() @IsIn(STATUS) status?: 'draft' | 'published';
}
export class EpisodeDto {
  @ApiProperty({ type: String }) @BigIntField() publicationId: bigint;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(100000) episodeNumber: number;
  @ApiPropertyOptional({ description: 'ویژه‌نامه' }) @IsOptional() @IsBoolean() isSpecial?: boolean;
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty() @Text(2, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() coverUrl?: string | null;
  @ApiProperty({ description: 'from POST /admin/uploads/audio' }) @ReqUrl() audioUrl: string;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) durationSeconds?: number | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) guests?: string | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date' }) @IsOptional() @Type(() => Date) @IsDate() publishedAt?: Date | null;
  @ApiPropertyOptional({ enum: STATUS }) @IsOptional() @IsIn(STATUS) status?: 'draft' | 'published';
}
