import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDate, IsIn, IsInt, IsOptional, Max, Min, ValidateIf } from 'class-validator';
import { BigIntField } from '../common/dto/common.dto';
import { OptSlug, OptText, OptUrl, Text } from '../common/dto/fields';
export class AlbumDto {
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty() @Text(2, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'events.id (phase 3)' }) @IsOptional() @BigIntField() eventId?: bigint | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date' }) @IsOptional() @Type(() => Date) @IsDate() takenAt?: Date | null;
  @ApiPropertyOptional({ enum: ['draft', 'published'] }) @IsOptional() @IsIn(['draft', 'published']) status?: 'draft' | 'published';
  @ApiPropertyOptional({ type: String, nullable: true, description: 'a photo of this album to use as cover' }) @IsOptional() @BigIntField() coverPhotoId?: bigint | null;
}
export class PhotoDto {
  @ApiPropertyOptional({ nullable: true }) @OptText(300) captionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) captionEn?: string | null;
  @ApiPropertyOptional({ nullable: true, description: "a video's poster (POST /admin/uploads/image); null removes it" }) @OptUrl() posterUrl?: string | null;
}

/** A video for an album: an MP4 uploaded with POST /admin/uploads/clip, or a link to a video on Aparat. */
export class VideoDto {
  @ApiPropertyOptional({ description: 'from POST /admin/uploads/clip (or aparatUrl)' }) @OptUrl() videoUrl?: string | null;
  @ApiPropertyOptional({ example: 'https://www.aparat.com/v/abc12', description: 'its page, its embed link or just its id (or videoUrl)' })
  @OptText(500)
  aparatUrl?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'from POST /admin/uploads/image' }) @OptUrl() posterUrl?: string | null;
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'from POST /admin/uploads/clip' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(24 * 3600)
  durationSeconds?: number | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) captionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) captionEn?: string | null;
}

/**
 * The id of an Aparat video from what an editor pastes: its page (aparat.com/v/abc12/title), its embed link
 * (…/embed/videohash/abc12/vt/frame) or the id itself. null when it's none of those.
 */
export function aparatHash(input: string): string | null {
  const s = input.trim();
  if (/^[A-Za-z0-9]{3,30}$/.test(s)) return s;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  if (!/(^|\.)aparat\.com$/i.test(u.hostname)) return null;
  const m = /\/v\/([A-Za-z0-9]{3,30})(?:\/|$)/.exec(u.pathname) ?? /\/videohash\/([A-Za-z0-9]{3,30})(?:\/|$)/.exec(u.pathname);
  return m?.[1] ?? null;
}
export class ReorderDto {
  @ApiProperty({ type: [String], description: 'photo ids in the new order' }) @IsArray() @ArrayMaxSize(2000) photoIds: string[];
}
