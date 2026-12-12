/**
 * The API's request bodies as TypeScript types, generated from the API's own OpenAPI contract
 * (backend/openapi.json → api-contract.gen.ts: `npm run api:contract`). Use them where a page sends a body:
 *
 *   api('/events/x/register', { json: { answers, team } satisfies Body<'RegisterDto'> })
 *
 * A field renamed, removed or made required on the API then fails `tsc` here, not in production.
 * (Response shapes are still hand-written in content-types.ts / types.ts: the API doesn't declare them yet.)
 */
import type { components } from './api-contract.gen';

export type Schemas = components['schemas'];
export type Body<N extends keyof Schemas> = Schemas[N];
