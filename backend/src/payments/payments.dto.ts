import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { BigIntField, PageQuery } from '../common/dto/common.dto';
import { Text } from '../common/dto/fields';
export class AdminPaymentsQuery extends PageQuery {
  @IsOptional() @IsIn(['pending', 'paid', 'failed', 'refunded']) status?: string;
  @IsOptional() @IsIn(['event', 'course']) purpose?: string;
  @IsOptional() @BigIntField() userId?: bigint;
}
export class RefundDto {
  @ApiProperty({ description: 'why; the money itself is returned from the Zarinpal panel' }) @Text(3, 250) reason: string;
}
