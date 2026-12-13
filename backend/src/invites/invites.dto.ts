import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { BigIntField, PageQuery } from '../common/dto/common.dto';
import { IsIranMobile, normalizeIranMobile } from '../common/validators/iran';
export class CreateInviteDto {
  @ApiProperty() @Transform(({ value }) => normalizeIranMobile(value) ?? value) @IsIranMobile() phone: string;
  @ApiProperty() @Length(3, 200) fullNameFa: string;
  @ApiProperty({ example: 'instructor' }) @IsString() roleKey: string;
  @ApiPropertyOptional({ description: 'instructor profile (speakers.id) prepared by the admin' }) @IsOptional() @BigIntField() speakerId?: bigint;
}
export class InviteQuery extends PageQuery {
  @IsOptional() @IsIn(['pending', 'accepted', 'expired']) status?: 'pending' | 'accepted' | 'expired';
}
