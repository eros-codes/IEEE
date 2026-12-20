import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Matches, ValidateIf } from 'class-validator';
import { OptText, OptUrl, Text } from '../common/dto/fields';
export class MySpeakerDto {
  @ApiProperty() @Text(3, 200) fullNameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) fullNameEn?: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'دکترای مخابرات، دانشگاه تبریز' }) @OptText(200) headlineFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) bioFa?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'from POST /admin/uploads/image' }) @OptUrl() photoUrl?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @OptUrl()
  @ValidateIf((_, v) => !!v)
  @Matches(/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\//i, { message: 'لینک لینکدین باید با https://linkedin.com/ شروع شود' })
  linkedinUrl?: string | null;
}
