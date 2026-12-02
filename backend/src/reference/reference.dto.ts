import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayUnique, IsArray, IsBoolean, IsInt, IsOptional, Length, Min } from 'class-validator';
import { BigIntField } from '../common/dto/common.dto';

export class NamedDto {
  @ApiProperty() @Length(2, 200) nameFa: string;
  @ApiPropertyOptional() @IsOptional() @Length(2, 200) nameEn?: string;
}
export class SortedDto extends NamedDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}
export class ActiveSortedDto extends SortedDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class MajorDto extends NamedDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class CityDto extends NamedDto {
  @ApiProperty({ type: String }) @BigIntField() provinceId: bigint;
}
export class SpecializationDto extends SortedDto {
  @ApiProperty({ type: String }) @BigIntField() majorId: bigint;
}
export class FacultyMajorsDto {
  @ApiProperty({ type: [String] }) @IsArray() @ArrayUnique() majorIds: string[];
}
// PATCH bodies: same fields, all optional
export class PatchNamedDto {
  @ApiPropertyOptional() @IsOptional() @Length(2, 200) nameFa?: string;
  @ApiPropertyOptional() @IsOptional() @Length(2, 200) nameEn?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
