import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/** Per-request context, readable anywhere down the call chain (logs, the error filter). */
export interface RequestContext {
  requestId: string;
}
const store = new AsyncLocalStorage<RequestContext>();
export const currentRequestId = () => store.getStore()?.requestId;

/** A request id sent by the proxy (nginx $request_id) is kept if it looks like one; otherwise a new one is made. */
const GOOD_ID = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Gives every request an id (X-Request-Id: from nginx, or new), returns it in the response header, and keeps it in
 * the async context so every log line of that request carries it. Support asks the visitor for the id shown on the
 * error, and finds the request in the logs.
 */
export function requestContext(req: Request, res: Response, next: NextFunction) {
  const given = req.header('x-request-id');
  const requestId = given && GOOD_ID.test(given) ? given : randomUUID();
  res.setHeader('X-Request-Id', requestId);
  store.run({ requestId }, next);
}
