import { HttpException, HttpStatus } from '@nestjs/common';

/** Every error the API sends: { statusCode, code, message } — `code` is stable, `message` is Persian for the UI. */
export class AppError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string, details?: unknown) {
    super({ statusCode: status, code, message, ...(details ? { details } : {}) }, status);
  }
}
export const badRequest = (code: string, message: string, details?: unknown) => new AppError(HttpStatus.BAD_REQUEST, code, message, details);
export const unauthorized = (code = 'unauthorized', message = 'ابتدا وارد حساب کاربری شوید') => new AppError(HttpStatus.UNAUTHORIZED, code, message);
export const forbidden = (code = 'forbidden', message = 'به این بخش دسترسی ندارید') => new AppError(HttpStatus.FORBIDDEN, code, message);
export const notFound = (code = 'not_found', message = 'مورد درخواستی پیدا نشد') => new AppError(HttpStatus.NOT_FOUND, code, message);
export const conflict = (code: string, message: string, details?: unknown) => new AppError(HttpStatus.CONFLICT, code, message, details);
export const tooMany = (code: string, message: string, details?: unknown) => new AppError(HttpStatus.TOO_MANY_REQUESTS, code, message, details);
