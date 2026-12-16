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
