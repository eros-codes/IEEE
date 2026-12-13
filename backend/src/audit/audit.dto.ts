import { Type } from 'class-transformer';
import { IsDate, IsOptional, IsString, MaxLength } from 'class-validator';
import { BigIntField, PageQuery } from '../common/dto/common.dto';
export class AuditQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(40) entityType?: string;
  @IsOptional() @BigIntField() entityId?: bigint;
  @IsOptional() @BigIntField() actorId?: bigint;
  @IsOptional() @IsString() @MaxLength(60) action?: string;
  @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  @IsOptional() @Type(() => Date) @IsDate() to?: Date;
}
