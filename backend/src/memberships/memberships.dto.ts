import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, Equals, IsArray, IsBoolean, IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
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
export class MembershipQuery extends PageQuery {
  @IsOptional() @IsIn(['pending', 'approved', 'rejected']) status?: string;
}
