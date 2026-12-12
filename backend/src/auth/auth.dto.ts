import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';
import { IsIranMobile, normalizeIranMobile, toLatinDigits } from '../common/validators/iran';

const phone = () => Transform(({ value }) => (typeof value === 'string' ? (normalizeIranMobile(value) ?? value) : value));
const digits = () => Transform(({ value }) => (typeof value === 'string' ? toLatinDigits(value).trim() : value));
const lower = () => Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value));
const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const FA_NAME = /^[؀-ۿ‌\s]+$/;
const EN_NAME = /^[A-Za-z][A-Za-z\s.'-]*$/;

export class RequestLoginOtpDto {
  @ApiProperty({ example: '09121234567' }) @phone() @IsIranMobile() phone: string;
}
export class VerifyLoginOtpDto {
  @ApiProperty({ example: '09121234567' }) @phone() @IsIranMobile() phone: string;
  @ApiProperty({ example: '12345' }) @digits() @Matches(/^\d{5}$/, { message: 'کد ۵ رقمی است' }) code: string;
}
export class RegisterDto {
  @ApiProperty({ description: 'signupToken returned by /auth/otp/verify for a new phone' }) @IsString() signupToken: string;
  @ApiProperty() @trim() @Length(2, 100) @Matches(FA_NAME, { message: 'نام را فارسی بنویسید' }) firstNameFa: string;
  @ApiProperty() @trim() @Length(2, 100) @Matches(FA_NAME, { message: 'نام خانوادگی را فارسی بنویسید' }) lastNameFa: string;
  @ApiProperty() @lower() @IsEmail({}, { message: 'ایمیل معتبر نیست' }) @MaxLength(255) email: string;
  @ApiPropertyOptional() @IsOptional() @trim() @Length(2, 100) @Matches(EN_NAME, { message: 'نام انگلیسی فقط حروف لاتین' }) firstNameEn?: string;
  @ApiPropertyOptional() @IsOptional() @trim() @Length(2, 100) @Matches(EN_NAME, { message: 'نام انگلیسی فقط حروف لاتین' }) lastNameEn?: string;
}
export class PasswordLoginDto {
  @ApiProperty({ description: 'phone or email' }) @trim() @IsString() @MaxLength(255) login: string;
  @ApiProperty() @IsString() @MaxLength(128) password: string;
}
const PASSWORD = () => [
  MinLength(8, { message: 'رمز عبور حداقل ۸ کاراکتر' }),
  MaxLength(128),
  Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, { message: 'رمز عبور باید حرف و عدد داشته باشد' }),
];
function Password() {
  return (t: object, k: string) => PASSWORD().forEach((d) => d(t, k));
}
export class ResetPasswordRequestDto {
  @ApiProperty() @phone() @IsIranMobile() phone: string;
}
export class ResetPasswordDto {
  @ApiProperty() @phone() @IsIranMobile() phone: string;
  @ApiProperty() @digits() @Matches(/^\d{5}$/, { message: 'کد ۵ رقمی است' }) code: string;
  @ApiProperty() @IsString() @Password() newPassword: string;
}
export class ChangePasswordDto {
  @ApiPropertyOptional({ description: 'required if the user already has a password' }) @IsOptional() @IsString() @MaxLength(128) currentPassword?: string;
  @ApiProperty() @IsString() @Password() newPassword: string;
}
export class ConfirmCodeDto {
  @ApiProperty() @digits() @Matches(/^\d{5}$/, { message: 'کد ۵ رقمی است' }) code: string;
}
export class ChangeEmailDto {
  @ApiProperty() @lower() @IsEmail({}, { message: 'ایمیل معتبر نیست' }) @MaxLength(255) email: string;
}
export class ChangePhoneRequestDto {
  @ApiProperty() @phone() @IsIranMobile() phone: string;
}
export class ChangePhoneDto {
  @ApiProperty() @phone() @IsIranMobile() phone: string;
  @ApiProperty() @digits() @Matches(/^\d{5}$/, { message: 'کد ۵ رقمی است' }) code: string;
}
export class LangDto {
  @ApiProperty({ enum: ['fa', 'en'] }) @IsIn(['fa', 'en']) lang: 'fa' | 'en';
}
export class ConfirmEmailDto {
  @ApiProperty() @lower() @IsEmail({}, { message: 'ایمیل معتبر نیست' }) @MaxLength(255) email: string;
  @ApiProperty() @digits() @Matches(/^\d{5}$/, { message: 'کد ۵ رقمی است' }) code: string;
}
