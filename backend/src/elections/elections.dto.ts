import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDate, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { BigIntField, toBigInt } from '../common/dto/common.dto';
import { OptSlug, OptText, OptUrl, Text } from '../common/dto/fields';

export class ElectionDto {
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty({ example: 'انتخابات شورای مرکزی دورهٔ پنجم' }) @Text(3, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(10000) descriptionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(10000) descriptionEn?: string | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) termNumber?: number | null;
  @ApiProperty({ description: 'council seats' }) @Type(() => Number) @IsInt() @Min(1) @Max(50) seats: number;
  @ApiProperty({ description: 'how many candidates one voter may pick' }) @Type(() => Number) @IsInt() @Min(1) @Max(50) maxChoices: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() membersOnly?: boolean;
  @ApiPropertyOptional({ type: [String], description: 'may vote: only these faculties (empty: any); checked against education fixed at membership approval' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @Transform(({ value }) => (Array.isArray(value) ? value.map((v: unknown) => toBigInt(v)) : value))
  voterFacultyIds?: bigint[];
  @ApiPropertyOptional({ type: [String], description: 'may vote: only these majors (empty: any)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @Transform(({ value }) => (Array.isArray(value) ? value.map((v: unknown) => toBigInt(v)) : value))
  voterMajorIds?: bigint[];
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'may vote: entered in this year or later' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1360)
  @Max(1500)
  voterEntryYearMin?: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'may vote: entered in this year or earlier' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1360)
  @Max(1500)
  voterEntryYearMax?: number | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) @IsOptional() @Type(() => Date) @IsDate() candidacyOpensAt?: Date | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) @IsOptional() @Type(() => Date) @IsDate() candidacyClosesAt?: Date | null;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() votingStartsAt: Date;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() votingEndsAt: Date;
}
/** Show or hide elections on the whole site. */
export class ElectionsSiteDto {
  @ApiProperty() @IsBoolean() enabled: boolean;
}
export class CandidacyDto {
  @ApiPropertyOptional({ nullable: true, description: 'plans / manifesto' }) @OptText(10000) statementFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(10000) statementEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() photoUrl?: string | null;
}
export class CandidateDto extends CandidacyDto {
  @ApiPropertyOptional({ nullable: true, type: String, description: 'link to an account (optional for manual entries)' }) @IsOptional() @BigIntField() userId?: bigint | null;
  @ApiProperty() @Text(3, 200) fullNameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) fullNameEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(150) major?: string | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @Type(() => Number) @IsInt() @Min(1360) @Max(1500) entryYear?: number | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}
export class ReviewCandidateDto {
  @ApiProperty({ enum: ['approved', 'rejected'] }) @IsIn(['approved', 'rejected']) status: 'approved' | 'rejected';
}
export class VoteDto {
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @IsString({ each: true }) candidateIds: string[];
}
export class PublishDto {
  @ApiPropertyOptional({ type: [String], description: 'only when there is a tie at the last seat: who takes the seats' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  electedIds?: string[];
}
