import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, Equals, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { PageQuery } from '../common/dto/common.dto';
import { toLatinDigits } from '../common/validators/iran';
export class ApplyDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) applicantNote?: string;
  @ApiPropertyOptional({ type: [String], example: ['robotics', 'power'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(15)
  @IsString({ each: true })
  @Matches(/^[^,]{1,40}$/, { each: true, message: 'هر علاقه حداکثر ۴۰ کاراکتر و بدون ویرگول' })
  interests?: string[];
  @ApiPropertyOptional({ description: 'global IEEE member number, if any' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? toLatinDigits(value).trim() : value))
  @Matches(/^\d{4,30}$/, { message: 'شمارهٔ عضویت IEEE فقط عدد' })
  ieeeMemberNumber?: string;
  @ApiProperty({ description: 'must be true: statute accepted' }) @IsBoolean() @Equals(true, { message: 'پذیرش اساسنامه الزامی است' }) acceptTerms: boolean;
}
export class ReviewDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(0, 2000) adminNote?: string;
}
export class RejectDto {
  @ApiProperty({ description: 'shown to the applicant' }) @IsString() @Length(3, 2000) adminNote: string;
}
export const MEMBERSHIP_STATUSES = ['pending', 'awaiting_payment', 'approved', 'rejected', 'cancelled'] as const;
export class MembershipQuery extends PageQuery {
  @IsOptional() @IsIn(MEMBERSHIP_STATUSES) status?: string;
  @ApiPropertyOptional({ enum: ['blue', 'silver', 'gold'] }) @IsOptional() @IsIn(['blue', 'silver', 'gold']) tier?: string;
}

/** Percent off courses and events for each tier and for graduate members (members.review). */
export class TierDiscountsDto {
  @ApiProperty({ example: 5 }) @Type(() => Number) @IsInt() @Min(0) @Max(100) blue: number;
  @ApiProperty({ example: 10 }) @Type(() => Number) @IsInt() @Min(0) @Max(100) silver: number;
  @ApiProperty({ example: 25 }) @Type(() => Number) @IsInt() @Min(0) @Max(100) gold: number;
  @ApiProperty({ example: 15, description: "master's or PhD members" }) @Type(() => Number) @IsInt() @Min(0) @Max(100) graduate: number;
}

/** Move a member to another tier; the reason is kept in the tier history. */
export class SetTierDto {
  @ApiProperty({ enum: ['blue', 'silver', 'gold'] }) @IsIn(['blue', 'silver', 'gold'], { message: 'سطح نامعتبر است' }) tier: 'blue' | 'silver' | 'gold';
  @ApiProperty({ example: 'عضو شورای مرکزی' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(3, 500, { message: 'دلیل را بنویسید (حداقل ۳ کاراکتر)' })
  reason: string;
}

/** The one-time membership fee and the charity's share of it (members.review). */
export class MembershipTermsDto {
  @ApiProperty({ type: String, example: '5000000', description: 'rials; 0 = free (approval is enough)' })
  @Transform(({ value }) => (typeof value === 'string' ? toLatinDigits(value).trim() : String(value)))
  @Matches(/^\d{1,12}$/, { message: 'مبلغ را به عدد وارد کنید' })
  fee: string;
  @ApiProperty({ example: 20, description: 'percent of the fee that goes to the charity' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  charityPercent: number;
  @ApiPropertyOptional({ nullable: true, description: 'shown on the membership page once it is decided' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  charityName?: string | null;
}

/** The member's RFID card: its UID in hex as the reader shows it (separators are dropped); null takes it back. */
export class CardDto {
  @ApiPropertyOptional({ nullable: true, example: '04A1B2C3D4E5F6' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s:-]/g, '').toUpperCase() : value))
  @Matches(/^[0-9A-F]{8,20}$/, { message: 'شناسهٔ کارت باید ۸ تا ۲۰ رقم هگز باشد' })
  uid?: string | null;
}

// ───────── printed cards ─────────
/** The domain printed on cards (and in their QR) and the date new cards are valid until (members.review). */
export class CardSettingsDto {
  @ApiProperty({ example: 'ieee.tabrizu.ac.ir', description: 'no scheme, no path' }) @IsString() @MaxLength(220) domain: string;
  @ApiProperty({ example: '2027-09-22', description: 'YYYY-MM-DD (Gregorian; the panel picks it on a Jalali calendar)' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'تاریخ را درست انتخاب کنید' })
  validUntil: string;
}

export class CardPhotoReviewDto {
  @ApiProperty() @IsBoolean() approve: boolean;
  @ApiPropertyOptional({ description: 'required when rejecting; shown to the member' }) @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class CardListQuery extends PageQuery {
  @ApiPropertyOptional({ enum: ['queue', 'photos', 'issued'] }) @IsOptional() @IsIn(['queue', 'photos', 'issued']) view?: 'queue' | 'photos' | 'issued';
}

export class RevokeCardDto {
  @ApiProperty({ example: 'کارت گم شده' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(3, 300, { message: 'دلیل باطل کردن را بنویسید' })
  reason: string;
}

export class PrintCardsDto {
  @ApiProperty({ type: [String], example: ['12', '13'] })
  @IsArray()
  @ArrayMaxSize(60)
  @Matches(/^\d{1,19}$/, { each: true })
  ids: string[];
}
