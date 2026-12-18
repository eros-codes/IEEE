import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUrl, Length, Matches, ValidateIf } from 'class-validator';
import { normalizeFa } from '../utils/fa-text';
import { SLUG_RE } from '../utils/slug';

// The OpenAPI type of each kind of field. A `string | null` property reflects as Object at runtime, so without this
// the contract (openapi.json → the frontend's generated types) would describe these fields as objects.
const doc = (o: { required: boolean; min?: number; max?: number; nullable?: boolean; format?: string; pattern?: string }) =>
  ApiProperty({ type: String, required: o.required, nullable: o.nullable, minLength: o.min, maxLength: o.max, format: o.format, pattern: o.pattern });

// text is stored trimmed and with Persian ی/ک (see normalizeFa)
const trim = () => Transform(({ value }) => (typeof value === 'string' ? normalizeFa(value.trim()) : value));
/** '' → null so optional fields can be cleared from a form. */
const emptyToNull = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? null : typeof value === 'string' ? normalizeFa(value.trim()) : value));

/** Required text. */
export const Text = (min: number, max: number) => applyDecorators(doc({ required: true, min, max }), trim(), IsString(), Length(min, max));
/** Optional text; send null or '' to clear. */
export const OptText = (max: number, min = 1) =>
  applyDecorators(
    doc({ required: false, nullable: true, min, max }),
    emptyToNull(),
    IsOptional(),
    ValidateIf((_, v) => v !== null),
    IsString(),
    Length(min, max),
  );
/** Optional http(s) URL (uploaded file or external link); null/'' clears. */
export const OptUrl = () =>
  applyDecorators(
    doc({ required: false, nullable: true, max: 500, format: 'uri' }),
    emptyToNull(),
    IsOptional(),
    ValidateIf((_, v) => v !== null),
    IsUrl({ require_protocol: true, require_tld: false, protocols: ['http', 'https'] }, { message: 'نشانی باید با http یا https شروع شود' }),
    Length(1, 500),
  );
export const ReqUrl = () =>
  applyDecorators(
    doc({ required: true, max: 500, format: 'uri' }),
    trim(),
    IsUrl({ require_protocol: true, require_tld: false, protocols: ['http', 'https'] }, { message: 'نشانی باید با http یا https شروع شود' }),
    Length(1, 500),
  );
/** A page of this site (`/events/x`, `/about#council`) or an absolute http(s) address — nothing else ends up in an href. */
export const LINK_RE = /^(\/(?!\/)\S*|https?:\/\/\S+)$/i;
export const OptLink = () =>
  applyDecorators(
    doc({ required: false, nullable: true, max: 500, pattern: LINK_RE.source }),
    emptyToNull(),
    IsOptional(),
    ValidateIf((_, v) => v !== null),
    Matches(LINK_RE, { message: 'نشانی باید با / (صفحه‌ای از سایت) یا http/https شروع شود' }),
    Length(1, 500),
  );
/** Optional slug; generated from the title when missing. */
export const OptSlug = () =>
  applyDecorators(doc({ required: false, max: 120, pattern: SLUG_RE.source }), trim(), IsOptional(), Matches(SLUG_RE, { message: 'نامک فقط حروف، عدد و خط تیره' }), Length(1, 120));
