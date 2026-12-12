import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDate, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { BigIntField, PageQuery } from '../common/dto/common.dto';
import { IsNationalCode, IsPostalCode, toLatinDigits } from '../common/validators/iran';

const digits = () => Transform(({ value }) => (typeof value === 'string' ? toLatinDigits(value).trim() : value));
const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value));
const FA_NAME = /^[؀-ۿ‌\s]+$/;
const EN_NAME = /^[A-Za-z][A-Za-z\s.'-]*$/;

export class UpdateProfileDto {
  @ApiPropertyOptional() @IsOptional() @trim() @Length(2, 100) @Matches(FA_NAME, { message: 'نام را فارسی بنویسید' }) firstNameFa?: string;
  @ApiPropertyOptional() @IsOptional() @trim() @Length(2, 100) @Matches(FA_NAME, { message: 'نام خانوادگی را فارسی بنویسید' }) lastNameFa?: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @trim()
  @ValidateIf((_, v) => v !== null)
  @Length(2, 100)
  @Matches(EN_NAME, { message: 'نام انگلیسی فقط حروف لاتین' })
  firstNameEn?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @trim()
  @ValidateIf((_, v) => v !== null)
  @Length(2, 100)
  @Matches(EN_NAME, { message: 'نام انگلیسی فقط حروف لاتین' })
  lastNameEn?: string | null;
  @ApiPropertyOptional({ type: String, description: 'کد ملی (Iranian)', nullable: true })
  @IsOptional()
  @digits()
  @ValidateIf((_, v) => v !== null)
  @IsNationalCode()
  nationalCode?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'non-Iranian students: شماره اتباع / passport' })
  @IsOptional()
  @trim()
  @ValidateIf((_, v) => v !== null)
  @Length(5, 30)
  foreignId?: string | null;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true }) @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Date) @IsDate() birthDate?: Date | null;
  @ApiPropertyOptional({ enum: ['fa', 'en'] }) @IsOptional() @IsIn(['fa', 'en']) preferredLang?: 'fa' | 'en';
}

export const STUDENT_STATUS = ['tabriz', 'other_university', 'not_student'] as const;
export const DEGREE_LEVELS = ['associate', 'bachelor', 'master', 'phd'] as const;
export const LAST_DEGREES = ['diploma', 'associate', 'bachelor', 'master', 'phd'] as const;

export class EducationDto {
  @ApiProperty({ enum: STUDENT_STATUS }) @IsIn(STUDENT_STATUS) studentStatus: (typeof STUDENT_STATUS)[number];
  @ApiPropertyOptional() @IsOptional() @trim() @MaxLength(200) universityName?: string;
  @ApiPropertyOptional({ type: String }) @IsOptional() @BigIntField() facultyId?: bigint;
  @ApiPropertyOptional() @IsOptional() @trim() @MaxLength(200) facultyName?: string;
  @ApiPropertyOptional({ type: String }) @IsOptional() @BigIntField() majorId?: bigint;
  @ApiPropertyOptional({ type: String }) @IsOptional() @BigIntField() specializationId?: bigint;
  @ApiPropertyOptional({ enum: DEGREE_LEVELS }) @IsOptional() @IsIn(DEGREE_LEVELS) degreeLevel?: (typeof DEGREE_LEVELS)[number];
  @ApiPropertyOptional() @IsOptional() @digits() @Matches(/^[0-9A-Za-z-]{4,30}$/, { message: 'کد دانشجویی معتبر نیست' }) studentId?: string;
  @ApiPropertyOptional({ description: 'Jalali year, e.g. 1403' }) @IsOptional() @Type(() => Number) @IsInt() @Min(1360) @Max(1500) entryYear?: number;
  @ApiPropertyOptional({ enum: LAST_DEGREES, description: 'not_student only; for them major/faculty/student id are not stored' })
  @IsOptional()
  @IsIn(LAST_DEGREES)
  lastDegree?: (typeof LAST_DEGREES)[number];
}

export class ResidenceDto {
  @ApiProperty({ type: String }) @BigIntField() provinceId: bigint;
  @ApiProperty({ type: String }) @BigIntField() cityId: bigint;
  @ApiPropertyOptional({ enum: ['native', 'non_native'], description: 'students only' }) @IsOptional() @IsIn(['native', 'non_native']) residency?: 'native' | 'non_native';
  @ApiPropertyOptional() @IsOptional() @trim() @Length(10, 1000) address?: string;
  @ApiPropertyOptional() @IsOptional() @digits() @IsPostalCode() postalCode?: string;
  @ApiPropertyOptional({ type: String }) @IsOptional() @BigIntField() dormitoryId?: bigint;
  @ApiPropertyOptional() @IsOptional() @trim() @Length(2, 200) dormitoryOther?: string;
  @ApiPropertyOptional() @IsOptional() @digits() @Matches(/^\d{1,20}$/, { message: 'کد صندوق پستی فقط عدد' }) poBox?: string;
}

export class AdminUsersQuery extends PageQuery {
  @IsOptional() @IsString() role?: string;
  @IsOptional() @IsIn(['none', 'pending', 'approved', 'rejected']) membership?: 'none' | 'pending' | 'approved' | 'rejected';
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() active?: boolean;
  /** only people who hold some (unexpired) role: the branch's team */
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() staff?: boolean;
}
export class SetActiveDto {
  @ApiProperty() @IsBoolean() isActive: boolean;
}
