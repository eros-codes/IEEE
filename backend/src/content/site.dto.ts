import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDate, IsEmail, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { BigIntField, PageQuery } from '../common/dto/common.dto';
import { OptLink, OptText, OptUrl, Text } from '../common/dto/fields';
export const Sort = () => (t: object, k: string) => {
  IsOptional()(t, k);
  Type(() => Number)(t, k);
  IsInt()(t, k);
  Min(0)(t, k);
};
/** A team section's anchor on /about: lower-case latin, digits and dashes (the database checks the same). */
export const ANCHOR_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const TIERS = ['gold', 'silver', 'bronze', 'partner', 'media'] as const;
export const BANNER_KINDS = ['deadline', 'live', 'release'] as const;
export class ReorderDto {
  @ApiProperty({ type: [String], description: 'ids in display order' }) @IsArray() @ArrayMaxSize(500) ids: string[];
}
// ───────────────────────── team ─────────────────────────
export class TeamMemberDto {
  @ApiPropertyOptional({ type: String, nullable: true, description: 'link to an account (optional)' }) @IsOptional() @BigIntField() userId?: bigint | null;
  @ApiProperty() @Text(3, 200) fullNameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) fullNameEn?: string | null;
  @ApiProperty({ type: String, description: 'the team section (GET /admin/team-groups)' }) @BigIntField() groupId: bigint;
  @ApiProperty({ example: 'رئیس' }) @Text(2, 150) positionFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(150) positionEn?: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'کمیتهٔ آموزش' }) @OptText(100) committeeFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(100) committeeEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(3000) bioFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(3000) bioEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() photoUrl?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @ValidateIf((_, v) => v !== null)
  @IsEmail()
  @MaxLength(255)
  email?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() linkedinUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() githubUrl?: string | null;
  @ApiPropertyOptional() @Sort() sortOrder?: number;
}
export class TeamGroupDto {
  @ApiProperty({ type: String, pattern: ANCHOR_RE.source, example: 'council', description: 'its anchor on /about (#council)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  @Length(2, 60)
  @Matches(ANCHOR_RE, { message: 'شناسه فقط حروف کوچک انگلیسی، عدد و خط تیره' })
  slug: string;
  @ApiProperty({ example: 'شورای مرکزی' }) @Text(2, 100) nameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(100) nameEn?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'one line under the heading' }) @OptText(300) introFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) introEn?: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'انتخابات', description: 'a link beside the heading: its text…' }) @OptText(60) linkLabelFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(60) linkLabelEn?: string | null;
  @ApiPropertyOptional({ nullable: true, example: '/elections', description: '…and where it goes (both or neither)' }) @OptLink() linkUrl?: string | null;
  @ApiPropertyOptional({ description: "its members appear in the home page's team section" }) @IsOptional() @IsBoolean() onHome?: boolean;
  @ApiPropertyOptional({ description: 'smaller cards, more per row' }) @IsOptional() @IsBoolean() compact?: boolean;
  @ApiPropertyOptional() @Sort() sortOrder?: number;
}
// ───────────────────────── achievements ─────────────────────────
export class AchievementDto {
  @ApiProperty() @Text(3, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) competitionName?: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'مقام اول' }) @OptText(100) rankLabelFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(100) rankLabelEn?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'names of the members involved' }) @OptText(500) people?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() imageUrl?: string | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date' }) @IsOptional() @Type(() => Date) @IsDate() achievedAt?: Date | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional() @Sort() sortOrder?: number;
}
// ───────────────────────── sponsors ─────────────────────────
export class SponsorDto {
  @ApiProperty() @Text(2, 200) nameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) nameEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() logoUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() website?: string | null;
  @ApiPropertyOptional({ enum: TIERS, nullable: true }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsIn(TIERS) tier?: (typeof TIERS)[number] | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @Sort() sortOrder?: number;
}
// ───────────────────────── FAQs ─────────────────────────
export const FAQ_PAGES = ['about', 'courses', 'events'] as const;
export type FaqPage = (typeof FAQ_PAGES)[number];
export class FaqDto {
  @ApiProperty({ enum: FAQ_PAGES }) @IsIn(FAQ_PAGES) page: FaqPage;
  @ApiProperty() @Text(5, 300) questionFa: string;
  /** Plain text; a blank line starts a new paragraph. Short and direct: the first sentence should already answer. */
  @ApiProperty() @Text(5, 3000) answerFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) questionEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(3000) answerEn?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPublished?: boolean;
  @ApiPropertyOptional() @Sort() sortOrder?: number;
}
export class FaqQuery {
  @ApiProperty({ enum: FAQ_PAGES }) @IsIn(FAQ_PAGES) page: FaqPage;
}
// ───────────────────────── speakers ─────────────────────────
export class SpeakerDto {
  @ApiProperty() @Text(3, 200) fullNameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) fullNameEn?: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'دکترای مخابرات، دانشگاه تبریز' }) @OptText(200) headlineFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) headlineEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) bioFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) bioEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() photoUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() linkedinUrl?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class SpeakerQuery extends PageQuery {
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() active?: boolean;
}
// ───────────────────────── banners ─────────────────────────
export class BannerDto {
  @ApiProperty({ enum: BANNER_KINDS }) @IsIn(BANNER_KINDS) kind: (typeof BANNER_KINDS)[number];
  @ApiPropertyOptional({ nullable: true, example: 'فراخوان · همایش AI' }) @OptText(150) tagFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(150) tagEn?: string | null;
  @ApiProperty() @Text(3, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) bodyFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) bodyEn?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'empty = default illustration of the kind' }) @OptUrl() imageUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(50) buttonLabelFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(50) buttonLabelEn?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'absolute URL or a site path like /events/x' }) @OptLink() linkUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(50) secondaryLabelFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(50) secondaryLabelEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptLink() secondaryUrl?: string | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) @IsOptional() @Type(() => Date) @IsDate() showFrom?: Date | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) @IsOptional() @Type(() => Date) @IsDate() showUntil?: Date | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time', description: 'not for kind=release; the banner hides when it reaches zero' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  countdownTo?: Date | null;
  @ApiPropertyOptional({ nullable: true, example: 'تا پایان مهلت ارسال' }) @OptText(100) countdownLabelFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(100) countdownLabelEn?: string | null;
  @ApiPropertyOptional({ description: 'lower wins' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10000) priority?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
