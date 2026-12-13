/**
 * The API's contract as TypeScript types, generated from the API's own code (`npm run api:contract`):
 *
 *   Body<'RegisterDto'>            a request body, from backend/openapi.json → api-contract.gen.ts
 *     api('/events/x/register', { json: { answers, team } satisfies Body<'RegisterDto'> })
 *
 *   Res<'GET /api/events/{slug}'>   a response, in its JSON form (ids and dates as strings), read from the
 *                                   controllers' return types → api-responses.gen.ts
 *
 * The response types the pages use (content-types.ts, types.ts, admin-*.ts and a few in components) stay
 * hand-written, because they name what a page reads, not everything a route returns. api-contract.check.ts holds
 * each of them to its route: a field renamed, removed or retyped on the API then fails `tsc` here, not in production.
 */
import type { components } from './api-contract.gen';
import type { ApiResponses } from './api-responses.gen';

export type Schemas = components['schemas'];
export type Body<N extends keyof Schemas> = Schemas[N];

export type Route = keyof ApiResponses;
export type Res<R extends Route> = ApiResponses[R];
