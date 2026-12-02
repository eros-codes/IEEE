import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayUnique, IsArray, IsDate, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class CreateRoleDto {
  @ApiProperty({ example: 'council_member' }) @Matches(/^[a-z][a-z0-9_]{2,39}$/, { message: 'کلید نقش: حروف کوچک لاتین، عدد و _' }) roleKey: string;
  @ApiProperty() @Length(2, 100) nameFa: string;
  @ApiPropertyOptional() @IsOptional() @Length(2, 100) nameEn?: string;
  @ApiPropertyOptional() @IsOptional() @MaxLength(300) descriptionFa?: string;
}
export class UpdateRoleDto {
  @ApiPropertyOptional() @IsOptional() @Length(2, 100) nameFa?: string;
  @ApiPropertyOptional() @IsOptional() @Length(2, 100) nameEn?: string;
  @ApiPropertyOptional() @IsOptional() @MaxLength(300) descriptionFa?: string;
}
export class SetRolePermissionsDto {
  @ApiProperty({ type: [String], example: ['content.manage'] }) @IsArray() @ArrayUnique() @IsString({ each: true }) permissions: string[];
}
export class GrantRoleDto {
  @ApiProperty({ example: 'content_editor' }) @IsString() roleKey: string;
  @ApiPropertyOptional({ description: 'role ends at this time (e.g. end of council term)' }) @IsOptional() @Type(() => Date) @IsDate() expiresAt?: Date;
}
