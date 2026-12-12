import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { currentRequestId } from './request-context';

/**
 * Nest's logger with the request id added. LOG_FORMAT=json (the default in production) prints one JSON object per
 * line — {level, pid, timestamp, message, context, requestId, stack} — for a log shipper (Loki, ELK, journald);
 * otherwise the usual readable lines, with the id in the context.
 */
export class AppLogger extends ConsoleLogger {
  constructor(opts: { json: boolean; levels: LogLevel[] }) {
    super({ json: opts.json, logLevels: opts.levels, colors: opts.json ? false : undefined, compact: opts.json ? true : undefined });
  }

  protected getJsonLogObject(message: unknown, options: { context: string; logLevel: LogLevel; writeStreamType?: 'stdout' | 'stderr'; errorStack?: unknown }) {
    const o = super.getJsonLogObject(message, options);
    const requestId = currentRequestId();
    return requestId ? { ...o, requestId } : o;
  }

  protected formatContext(context: string): string {
    const id = currentRequestId();
    return super.formatContext(id ? `${context} ${id.slice(0, 8)}` : context);
  }
}
