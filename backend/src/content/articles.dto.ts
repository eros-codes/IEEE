import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { BigIntField, PageQuery } from '../common/dto/common.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export const ARTICLE_STATUSES = ['received', 'reviewing', 'revision', 'accepted', 'rejected', 'withdrawn'] as const;
/** What an editor may set (withdrawn is the author's). */
export const EDITOR_STATUSES = ['reviewing', 'revision', 'accepted', 'rejected'] as const;

/** An article for the publication. The file is uploaded first (POST /api/me/uploads/article: PDF or .docx, ≤20MB). */
export class ArticleDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(5, 300) titleFa: string;
  @ApiProperty({ description: 'the authors, as they should be printed' }) @Transform(trim) @IsString() @Length(3, 500) authors: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(50, 5000, { message: 'چکیده بین ۵۰ تا ۵۰۰۰ کاراکتر باشد' }) abstractFa: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(300) keywords?: string;
  @ApiProperty({ description: 'URL returned by the upload' }) @IsString() @MaxLength(500) fileUrl: string;
  @ApiProperty({ description: 'the file’s original name, shown to the editors' }) @Transform(trim) @IsString() @Length(1, 200) fileName: string;
}

export class ArticleStatusDto {
  @ApiProperty({ enum: EDITOR_STATUSES }) @IsIn(EDITOR_STATUSES) status: (typeof EDITOR_STATUSES)[number];
  @ApiPropertyOptional({ description: 'shown to the author; required for revision and rejection' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(3000)
  note?: string;
}

export class ArticleIssueDto {
  @ApiPropertyOptional({ type: String, nullable: true, description: 'the issue it appears in; null takes it out' })
  @IsOptional()
  @BigIntField()
  issueId?: bigint | null;
}

export class ArticleQuery extends PageQuery {
  @IsOptional() @IsIn(ARTICLE_STATUSES) status?: string;
}
