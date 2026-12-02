import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUrl, Length, Matches, ValidateIf } from 'class-validator';
import { SLUG_RE } from '../utils/slug';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
/** '' → null so optional fields can be cleared from a form. */
const emptyToNull = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? null : typeof value === 'string' ? value.trim() : value));

/** Required text. */
export const Text = (min: number, max: number) => applyDecorators(trim(), IsString(), Length(min, max));
/** Optional text; send null or '' to clear. */
export const OptText = (max: number, min = 1) => applyDecorators(emptyToNull(), IsOptional(), ValidateIf((_, v) => v !== null), IsString(), Length(min, max));
/** Optional http(s) URL (uploaded file or external link); null/'' clears. */
export const OptUrl = () =>
  applyDecorators(emptyToNull(), IsOptional(), ValidateIf((_, v) => v !== null), IsUrl({ require_protocol: true, require_tld: false, protocols: ['http', 'https'] }, { message: 'نشانی باید با http یا https شروع شود' }), Length(1, 500));
export const ReqUrl = () => applyDecorators(trim(), IsUrl({ require_protocol: true, require_tld: false, protocols: ['http', 'https'] }, { message: 'نشانی باید با http یا https شروع شود' }), Length(1, 500));
/** Optional slug; generated from the title when missing. */
export const OptSlug = () => applyDecorators(trim(), IsOptional(), Matches(SLUG_RE, { message: 'نامک فقط حروف، عدد و خط تیره' }), Length(1, 120));
