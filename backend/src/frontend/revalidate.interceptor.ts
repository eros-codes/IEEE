import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { Observable, tap } from 'rxjs';
import { scheduledAt, tagsForRoute } from './revalidate.rules';
import { RevalidateService } from './revalidate.service';

const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * After every successful write under /api/admin/, queues the cache tags of the public pages it affects.
 * One place instead of a call in every service; failed requests (errors) never trigger anything.
 */
@Injectable()
export class RevalidateInterceptor implements NestInterceptor {
  constructor(private rv: RevalidateService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http' || !this.rv.enabled) return next.handle();
    const req = ctx.switchToHttp().getRequest<Request>();
    if (!WRITES.has(req.method)) return next.handle();
    const tags = tagsForRoute((req.route as { path?: string } | undefined)?.path ?? '');
    if (!tags.length) return next.handle();
    return next.handle().pipe(tap((body) => this.rv.queue(tags, scheduledAt(body))));
  }
}
