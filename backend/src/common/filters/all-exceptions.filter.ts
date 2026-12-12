import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { Prisma } from '../../generated/prisma/client';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly log = new Logger('Exceptions');

  catch(ex: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const [status, body] = this.map(ex);
    if (status >= 500) this.log.error(ex instanceof Error ? (ex.stack ?? ex.message) : String(ex));
    res.status(status).json(body);
  }

  private map(ex: unknown): [number, Record<string, unknown>] {
    if (ex instanceof HttpException) {
      const status = ex.getStatus();
      if (status === 413) return [413, { statusCode: 413, code: 'payload_too_large', message: 'حجم درخواست یا فایل بیش از حد مجاز است' }];
      const r = ex.getResponse();
      if (typeof r === 'object' && r && 'code' in r) return [status, r as Record<string, unknown>];
      // class-validator / built-in Nest errors
      const message = typeof r === 'object' && r && 'message' in r ? (r as { message: unknown }).message : ex.message;
      const code = status === 400 ? 'validation_failed' : status === 404 ? 'not_found' : status === 429 ? 'too_many_requests' : `http_${status}`;
      // unknown routes: don't echo the method/path back
      const msg = status === 400 ? 'اطلاعات ارسالی معتبر نیست' : status === 404 ? 'پیدا نشد' : String(message);
      return [status, { statusCode: status, code, message: msg, ...(status === 400 ? { details: message } : {}) }];
    }
    if (ex instanceof Prisma.PrismaClientKnownRequestError && (ex.meta?.code === '23514' || /Code: `23514`/.test(ex.message))) {
      return [400, { statusCode: 400, code: 'constraint_failed', message: 'اطلاعات با قوانین دیتابیس سازگار نیست' }];
    }
    if (ex instanceof Prisma.PrismaClientKnownRequestError) {
      const fields = (ex.meta?.target ?? ex.meta?.field_name ?? ex.meta?.constraint) as unknown;
      switch (ex.code) {
        case 'P2002':
          return [409, { statusCode: 409, code: 'duplicate', message: 'این مقدار قبلاً ثبت شده است', details: { fields } }];
        case 'P2025':
          return [404, { statusCode: 404, code: 'not_found', message: 'مورد درخواستی پیدا نشد' }];
        case 'P2003':
          return [400, { statusCode: 400, code: 'invalid_reference', message: 'به رکوردی ارجاع داده شده که وجود ندارد یا هنوز استفاده می‌شود', details: { fields } }];
        case 'P2004':
          return [400, { statusCode: 400, code: 'constraint_failed', message: 'اطلاعات با قوانین دیتابیس سازگار نیست' }];
      }
    }
    // body-parser / http-errors (bad JSON, body too large): client errors, not 500s
    const he = ex as { status?: number; type?: string; expose?: boolean };
    if (typeof he?.status === 'number' && he.status >= 400 && he.status < 500 && he.expose) {
      if (he.status === 413) return [413, { statusCode: 413, code: 'payload_too_large', message: 'حجم درخواست بیش از حد مجاز است' }];
      return [he.status, { statusCode: he.status, code: he.type === 'entity.parse.failed' ? 'bad_json' : `http_${he.status}`, message: 'درخواست نامعتبر است' }];
    }
    // CHECK constraint violations from Postgres come through the driver adapter as 23514
    const pgCode = (ex as { cause?: { code?: string }; code?: string })?.cause?.code;
    if (pgCode === '23514') return [400, { statusCode: 400, code: 'constraint_failed', message: 'اطلاعات با قوانین دیتابیس سازگار نیست' }];
    return [HttpStatus.INTERNAL_SERVER_ERROR, { statusCode: 500, code: 'internal_error', message: 'خطای داخلی سرور' }];
  }
}
