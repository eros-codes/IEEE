import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDate, IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';
import { BigIntField, PageQuery } from '../common/dto/common.dto';
import { OptText, Text } from '../common/dto/fields';
import { toLatinDigits } from '../common/validators/iran';
export class PayoutInfoDto {
  @ApiProperty({ example: 'IR062960000000100324200001' })
  @Transform(({ value }) =>
    typeof value === 'string'
      ? toLatinDigits(value)
          .replace(/[\s-]/g, '')
          .toUpperCase()
          .replace(/^(\d{24})$/, 'IR$1')
      : value,
  )
  @Matches(/^IR\d{24}$/, { message: 'شمارهٔ شبا: IR و ۲۴ رقم' })
  iban: string;
  @ApiProperty() @Text(3, 200) holderName: string;
}
export class EarningsQuery extends PageQuery {
  @IsOptional() @BigIntField() speakerId?: bigint;
  @IsOptional() @BigIntField() payoutId?: bigint;
  @IsOptional() @IsIn(['pending', 'available', 'paid', 'reversed']) status?: string;
}
export class PayoutsQuery extends PageQuery {
  @IsOptional() @BigIntField() speakerId?: bigint;
  @IsOptional() @IsIn(['draft', 'paid', 'cancelled']) status?: string;
}
export class CreatePayoutDto {
  @ApiProperty({ type: String }) @BigIntField() speakerId: bigint;
  @ApiPropertyOptional({ type: [String], description: 'specific earnings; empty = everything available' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5000)
  @IsString({ each: true })
  earningIds?: string[];
  @ApiPropertyOptional({ type: String, format: 'date' }) @IsOptional() @Type(() => Date) @IsDate() periodFrom?: Date;
  @ApiPropertyOptional({ type: String, format: 'date' }) @IsOptional() @Type(() => Date) @IsDate() periodTo?: Date;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) note?: string | null;
}
export class PaidDto {
  @ApiProperty({ description: 'bank transfer tracking number' }) @Length(3, 100) bankReference: string;
}
