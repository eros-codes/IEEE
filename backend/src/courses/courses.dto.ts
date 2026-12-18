import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  Matches,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateBy,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { BigIntField, PageQuery } from '../common/dto/common.dto';
import { OptSlug, OptText, OptUrl, Text } from '../common/dto/fields';

const Money = () => (t: object, k: string) => {
  Transform(({ value }) =>
    value === null || value === '' ? null : value === undefined ? undefined : typeof value === 'bigint' ? value : /^\d{1,15}$/.test(String(value)) ? BigInt(value) : value,
  )(t, k);
  ValidateBy({ name: 'isRials', validator: { validate: (v) => typeof v === 'bigint' && v >= 0n, defaultMessage: () => 'مبلغ باید عدد صحیح (ریال) باشد' } })(t, k);
};

export class CourseDto {
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty() @Text(3, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) summaryFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) summaryEn?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'HTML, sanitized' }) @IsOptional() @IsString() @MaxLength(200_000) descriptionFa?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsString() @MaxLength(200_000) descriptionEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) prerequisitesFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) prerequisitesEn?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'one item per line' }) @OptText(5000) outcomesFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) outcomesEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() coverUrl?: string | null;
  @ApiPropertyOptional({ enum: ['beginner', 'intermediate', 'advanced'], nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsIn(['beginner', 'intermediate', 'advanced'])
  level?: string | null;
  @ApiPropertyOptional({ enum: ['fa', 'en'] }) @IsOptional() @IsIn(['fa', 'en']) contentLang?: 'fa' | 'en';
  @ApiPropertyOptional({ type: String, description: 'Rials; courses.manage only' }) @IsOptional() @Money() price?: bigint;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'struck-through old price' }) @IsOptional() @Money() listPrice?: bigint | null;
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @Money() memberPrice?: bigint | null;
  @ApiPropertyOptional({ description: 'members get their tier discount off the member price (default true); courses.manage only' })
  @IsOptional()
  @IsBoolean()
  tierDiscount?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() hasCertificate?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional({ enum: ['video', 'in_person'], description: 'in_person: held in a classroom, no videos; courses.manage only' })
  @IsOptional()
  @IsIn(['video', 'in_person'])
  delivery?: 'video' | 'in_person';
}

export class AnnounceDto {
  @ApiProperty({ description: 'true: on the site as «به‌زودی» until it is published' }) @IsBoolean() on: boolean;
}

export class PresaleDto {
  @ApiProperty({ description: 'true: a «به‌زودی» video course can be bought before it is published' }) @IsBoolean() on: boolean;
  @ApiPropertyOptional({ example: '2027-01-21', description: 'the day it is promised for (Tehran calendar day); required to turn pre-sale on' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startsOn?: string;
}

export class RefundRequestDto {
  @ApiPropertyOptional({ description: 'why, for finance (optional)' }) @OptText(500) note?: string;
}

export class LessonItem {
  @ApiPropertyOptional({ type: String }) @IsOptional() @BigIntField() id?: bigint;
  @ApiProperty() @Text(2, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionEn?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFreePreview?: boolean;
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: "the video's length, for a lesson whose video length couldn't be read (a measured length is never replaced)",
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(86_400)
  durationSeconds?: number | null;
}
export class SectionItem {
  @ApiPropertyOptional({ type: String }) @IsOptional() @BigIntField() id?: bigint;
  @ApiProperty() @Text(2, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiProperty({ type: [LessonItem] }) @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => LessonItem) lessons: LessonItem[];
}
export class CurriculumDto {
  @ApiProperty({ type: [SectionItem], description: 'whole curriculum in order; items with id are kept, missing ones deleted' })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SectionItem)
  sections: SectionItem[];
}

export class InstructorItem {
  @ApiProperty({ type: String }) @BigIntField() speakerId: bigint;
  @ApiPropertyOptional({ description: 'may edit content & upload videos' }) @IsOptional() @IsBoolean() canEdit?: boolean;
  @ApiPropertyOptional({ type: Number, nullable: true, description: '% of each sale paid to this instructor' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  revenueSharePercent?: number | null;
}
export class InstructorsDto {
  @ApiProperty({ type: [InstructorItem] }) @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => InstructorItem) items: InstructorItem[];
}

export class AttachmentDto {
  @ApiProperty() @Text(2, 300) title: string;
  @ApiProperty({ description: 'the `url` from POST /admin/uploads/attachment (private:attachments/…)' })
  @Matches(/^private:attachments\/\d{4}\/\d{2}\/[A-Za-z0-9_-]{16}\.(pdf|zip)$/, { message: 'فایل را از طریق آپلود پیوست بفرستید' })
  fileUrl: string;
}

export class ReviewDto {
  @ApiProperty({ enum: ['approve', 'request_changes'] }) @IsIn(['approve', 'request_changes']) decision: 'approve' | 'request_changes';
  @ApiPropertyOptional({ nullable: true, description: 'required when requesting changes' }) @OptText(5000) note?: string | null;
}

export class CoursesQuery extends PageQuery {
  @IsOptional() @IsIn(['beginner', 'intermediate', 'advanced']) level?: string;
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() featured?: boolean;
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() free?: boolean;
}
export class AdminCoursesQuery extends PageQuery {
  @IsOptional() @IsIn(['draft', 'in_review', 'changes_requested', 'published', 'archived']) status?: string;
}

export class EnrollDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 40) discountCode?: string;
}
export class ProgressDto {
  @ApiProperty({ description: 'current player position, seconds' }) @Type(() => Number) @IsInt() @Min(0) @Max(100_000) positionSeconds: number;
  @ApiPropertyOptional({ description: 'seconds actually played since the last report (the server caps it by wall-clock time)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3600)
  watchedDelta?: number;
  @ApiPropertyOptional({ description: 'the playback session from GET /lessons/{id}/play; refused (409) once another device took over' })
  @IsOptional()
  @Matches(/^[A-Z0-9]{12}$/)
  sessionId?: string;
}

// ───────── exams ─────────
export class ExamDto {
  @ApiProperty() @Text(3, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) instructionsFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) instructionsEn?: string | null;
  @ApiPropertyOptional({ description: '% to pass' }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) passingScore?: number;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(1) @Max(600) timeLimitMinutes?:
    number | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(20) maxAttempts?: number;
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'random subset size; empty = all questions' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  questionsPerAttempt?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() shuffleOptions?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class OptionItem {
  @ApiPropertyOptional({ type: String, description: 'existing option (needed once the question has answers)' }) @IsOptional() @BigIntField() id?: bigint;
  @ApiProperty() @Text(1, 2000) bodyFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(2000) bodyEn?: string | null;
  @ApiProperty() @IsBoolean() isCorrect: boolean;
}
export class QuestionDto {
  @ApiProperty() @Text(3, 5000) bodyFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) bodyEn?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'shown after submit' }) @OptText(5000) explanationFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) explanationEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() imageUrl?: string | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) points?: number;
  @ApiProperty({ type: [OptionItem], description: '2–10 options, exactly one with isCorrect=true' })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => OptionItem)
  options: OptionItem[];
}
export class AnswerItem {
  @ApiProperty({ type: String }) @BigIntField() questionId: bigint;
  /** every question has one right option, so one pick; null clears the answer */
  @ApiProperty({ type: String, nullable: true }) @ValidateIf((_, v) => v !== null) @BigIntField() optionId: bigint | null;
}
export class AnswersDto {
  @ApiProperty({ type: [AnswerItem] }) @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => AnswerItem) answers: AnswerItem[];
}
