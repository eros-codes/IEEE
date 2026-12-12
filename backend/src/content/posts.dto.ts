import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDate, IsIn, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { BigIntField, PageQuery } from '../common/dto/common.dto';
import { OptSlug, OptText, OptUrl, Text } from '../common/dto/fields';

export const POST_TYPES = ['news', 'blog'] as const;
export const POST_STATUSES = ['draft', 'scheduled', 'published'] as const;

export class PostDto {
  @ApiProperty({ enum: POST_TYPES }) @IsIn(POST_TYPES) postType: 'news' | 'blog';
  @ApiPropertyOptional({ description: 'generated from the title when empty' }) @OptSlug() slug?: string;
  @ApiProperty() @Text(3, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) summaryFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) summaryEn?: string | null;
  @ApiProperty({ description: 'HTML from the editor; sanitized on save' }) @IsString() @Length(1, 500_000) bodyFa: string;
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsString() @MaxLength(500_000) bodyEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() coverUrl?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @BigIntField() categoryId?: bigint | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'events.id (phase 3)' }) @IsOptional() @BigIntField() relatedEventId?: bigint | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'computed from the body when empty' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(300)
  readingMinutes?: number | null;
  @ApiPropertyOptional({ enum: POST_STATUSES }) @IsOptional() @IsIn(POST_STATUSES) status?: (typeof POST_STATUSES)[number];
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time', description: 'required for scheduled; defaults to now when publishing' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  publishedAt?: Date | null;
  @ApiPropertyOptional({ type: [String], description: 'tag names; new ones are created' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(15)
  @IsString({ each: true })
  @Length(1, 100, { each: true })
  tags?: string[];
}
export class UpdatePostDto implements Partial<PostDto> {
  @ApiPropertyOptional({ enum: POST_TYPES }) @IsOptional() @IsIn(POST_TYPES) postType?: 'news' | 'blog';
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiPropertyOptional() @IsOptional() @Text(3, 300) titleFa?: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) summaryFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) summaryEn?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 500_000) bodyFa?: string;
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsString() @MaxLength(500_000) bodyEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() coverUrl?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @BigIntField() categoryId?: bigint | null;
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @BigIntField() relatedEventId?: bigint | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(300) readingMinutes?: number | null;
  @ApiPropertyOptional({ enum: POST_STATUSES }) @IsOptional() @IsIn(POST_STATUSES) status?: (typeof POST_STATUSES)[number];
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) @IsOptional() @Type(() => Date) @IsDate() publishedAt?: Date | null;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(15) @IsString({ each: true }) @Length(1, 100, { each: true }) tags?: string[];
}

export class PublicPostsQuery extends PageQuery {
  @IsOptional() @IsIn(POST_TYPES) type?: 'news' | 'blog';
  @IsOptional() @IsString() @MaxLength(100) category?: string;
  @IsOptional() @IsString() @MaxLength(100) tag?: string;
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() featured?: boolean;
}
export class AdminPostsQuery extends PublicPostsQuery {
  @IsOptional() @IsIn(POST_STATUSES) status?: (typeof POST_STATUSES)[number];
}

export class CategoryDto {
  @ApiProperty({ enum: POST_TYPES }) @IsIn(POST_TYPES) postType: 'news' | 'blog';
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty() @Text(2, 100) nameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(100) nameEn?: string | null;
}
export class TagDto {
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty() @Text(1, 100) nameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(100) nameEn?: string | null;
}
