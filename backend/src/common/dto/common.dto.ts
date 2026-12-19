import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateBy } from 'class-validator';
import { badRequest } from '../errors';
import { normalizeFa } from '../utils/fa-text';

export class PageQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize = 20;
  @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? normalizeFa(value) : value)) @IsString() @MaxLength(100) q?: string;
}

/** `?lang=en`: only items that have an English title (the English pages never mix in Persian titles). */
export class LangQuery extends PageQuery {
  @IsOptional() @IsIn(['en']) lang?: 'en';
}
/** Prisma filter for `lang=en`: an English title that isn't empty. */
export const hasEnglishTitle = (lang?: 'en') => (lang === 'en' ? { titleEn: { not: null, notIn: [''] } } : {});

export const pageArgs = (p: PageQuery) => ({ skip: (p.page - 1) * p.pageSize, take: p.pageSize });
export const paged = <T>(items: T[], total: number, p: PageQuery) => ({ items, total, page: p.page, pageSize: p.pageSize, pages: Math.ceil(total / p.pageSize) });

/** "42" → 42n; used for :id params and id fields in bodies. */
export function toBigInt(v: unknown, field = 'id'): bigint {
  if (typeof v === 'bigint') return v;
  if ((typeof v === 'string' && /^\d{1,19}$/.test(v)) || (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0)) return BigInt(v);
  throw badRequest('invalid_id', `شناسهٔ ${field} معتبر نیست`);
}
/** For DTO fields: `@BigIntField() facultyId: bigint` (add @IsOptional() for optional/nullable ones). Accepts "42" or 42. */
export function BigIntField(): PropertyDecorator {
  // null / '' → null (clears an optional reference), missing stays undefined
  const transform = Transform(({ value, key }) => (value === undefined ? undefined : value === null || value === '' ? null : toBigInt(value, key)));
  const check = ValidateBy({ name: 'isBigIntId', validator: { validate: (v) => typeof v === 'bigint', defaultMessage: (a) => `${a?.property} الزامی است` } });
  return (target, key) => {
    transform(target, key);
    check(target, key);
  };
}
