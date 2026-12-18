import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { BigIntField, PageQuery } from '../common/dto/common.dto';
import { Text } from '../common/dto/fields';
export class AdminPaymentsQuery extends PageQuery {
  @IsOptional() @IsIn(['pending', 'paid', 'failed', 'refunded']) status?: string;
  @IsOptional() @IsIn(['event', 'course', 'membership']) purpose?: string;
  @IsOptional() @BigIntField() userId?: bigint;
  /** only course payments whose buyer asked for a refund before the course was published (still to refund) */
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() refundRequested?: boolean;
}
export class RefundDto {
  @ApiProperty({ description: 'why; the money itself is returned from the Zarinpal panel' }) @Text(3, 250) reason: string;
}
