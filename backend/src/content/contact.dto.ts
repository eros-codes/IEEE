import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { BigIntField, PageQuery } from '../common/dto/common.dto';
import { OptText, Text } from '../common/dto/fields';
import { IsIranMobile, normalizeIranMobile } from '../common/validators/iran';
export const TYPES = ['contact', 'partnership'] as const;
export const STATUSES = ['new', 'in_progress', 'closed'] as const;
export class ContactDto {
  @ApiProperty({ enum: TYPES, description: 'partnership = همکاری / حمایت مالی' }) @IsIn(TYPES) messageType: (typeof TYPES)[number];
  @ApiProperty() @Text(3, 200) fullName: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) organization?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() || null : value))
  @ValidateIf((_, v) => v !== null)
  @IsEmail({}, { message: 'ایمیل معتبر نیست' })
  @MaxLength(255)
  email?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() ? (normalizeIranMobile(value) ?? value) : null))
  @ValidateIf((_, v) => v !== null)
  @IsIranMobile()
  phone?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) subject?: string | null;
  @ApiProperty() @Text(10, 5000) message: string;
  @ApiPropertyOptional({ description: 'honeypot: hidden field, must stay empty' }) @IsOptional() @IsString() @MaxLength(200) website?: string;
}
export class InboxQuery extends PageQuery {
  @IsOptional() @IsIn(STATUSES) status?: (typeof STATUSES)[number];
  @IsOptional() @IsIn(TYPES) type?: (typeof TYPES)[number];
  @IsOptional() @IsIn(['me']) assigned?: 'me';
}
export class UpdateMessageDto {
  @ApiPropertyOptional({ enum: STATUSES }) @IsOptional() @IsIn(STATUSES) status?: (typeof STATUSES)[number];
  @ApiPropertyOptional({ type: String, nullable: true, description: 'refer to a staff member (needs at least one role)' }) @IsOptional() @BigIntField() assignedTo?: bigint | null;
}
export class ReplyDto {
  @ApiProperty({ enum: ['reply', 'note'], description: 'reply = emailed to the sender; note = internal only' }) @IsIn(['reply', 'note']) kind: 'reply' | 'note';
  @ApiProperty() @Text(2, 10000) body: string;
}
