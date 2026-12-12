'use client';

import { keepPreviousData, QueryClient, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { api, ApiError, errorText } from './api';

/**
 * Client-side data layer (TanStack Query) for everything a signed-in person loads in the browser: account pages,
 * the instructor panel and the admin panel. Public pages are still rendered on the server (lib/content.ts).
 *
 * Every GET is cached under ['api', path]. Two components asking for the same path share one request. A page
 * opened again shows its cached copy at once and refetches it (stale-while-revalidate), so it's never older than
 * the visit; after a change, invalidate(prefix) refetches the open ones that start with it.
 */

/** A 4xx is an answer (not found, not allowed, bad input), not a hiccup: retrying won't change it. */
const retry = (count: number, e: unknown) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && count < 2;

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry,
        staleTime: 0, // shown from cache at once, refetched on every mount: a page is never older than the visit
        refetchOnWindowFocus: false, // admin forms: switching tabs must not reload the data under someone's edits
      },
      mutations: { retry: false },
    },
  });
}

export const apiKey = (path: string, form = false): QueryKey => [form ? 'api-form' : 'api', path];

export interface ApiQuery<T> {
  /** The data; undefined until the first answer (and while `path` is null). */
  data: T | undefined;
  /** A readable error for the page, or null. */
  failed: string | null;
  error: unknown;
  loading: boolean;
  /** A request is running (the first one or a reload). */
  fetching: boolean;
  /** When the data was last received (ms), or null before the first answer. */
  updatedAt: number | null;
  /** Fetch again now (the "try again" button, or after a change only this component cares about). */
  reload: () => Promise<void>;
  /** Replace the cached copy (e.g. with the object a save returned), so every reader updates without a refetch. */
  set: (data: T | ((old: T | undefined) => T | undefined)) => void;
}

/**
 * GET `path` through api() (session refresh, CSRF and errors as everywhere else). `null` waits (e.g. until the
 * user is known or an id is chosen). `keep` keeps showing the previous data while a new path loads (paging, filters).
 */
export interface ApiOptions {
  /**
   * Keep showing the previous data while a new path loads (paging, filters). A string keeps it only while the
   * previous path starts with it (e.g. the same course's students, not another course's).
   */
  keep?: boolean | string;
  /** Data copied into a form (see useAdopt): fetched when the form opens, never refetched on its own. */
  manual?: boolean;
  /** The page's own wording for an error (e.g. 404 → «این دوره پیدا نشد»); falls back to errorText. */
  why?: (e: unknown) => string | null | undefined;
  /** Poll: a fixed interval, or one decided from the data (e.g. while photos are still processing). */
  refetchInterval?: number | ((data: unknown) => number | false | undefined);
  /** Refetch when the tab becomes visible again (live boards). Off by default: forms mustn't reload under an edit. */
  refetchOnFocus?: boolean;
}

export function useApi<T>(path: string | null, opts: ApiOptions = {}): ApiQuery<T> {
  const qc = useQueryClient();
  const key = apiKey(path ?? '', opts.manual);
  const q = useQuery<T>({
    queryKey: key,
    queryFn: ({ signal }) => (path === null ? Promise.reject(new Error('useApi: no path')) : api<T>(path, { signal })),
    enabled: path !== null,
    placeholderData:
      typeof opts.keep === 'string'
        ? (prev, prevQuery) => (typeof prevQuery?.queryKey[1] === 'string' && prevQuery.queryKey[1].startsWith(opts.keep as string) ? prev : undefined)
        : opts.keep
          ? keepPreviousData
          : undefined,
    refetchInterval:
      typeof opts.refetchInterval === 'function'
        ? (query) => (opts.refetchInterval as (d: unknown) => number | false | undefined)(query.state.data) ?? false
        : opts.refetchInterval,
    // a form's copy: its own cache entry, fetched fresh when the form opens, dropped when it closes, never refetched
    // in the background (only by reload() / invalidate()), so nothing overwrites what someone is typing
    ...(opts.manual ? { staleTime: Infinity, gcTime: 0 } : {}),
    ...(opts.refetchOnFocus ? { refetchOnWindowFocus: 'always' as const } : {}),
  });
  const { refetch } = q;
  // refetch() runs even a disabled query: without a path there is nothing to reload
  const hasPath = path !== null;
  const reload = useCallback(async () => {
    if (hasPath) await refetch();
  }, [refetch, hasPath]);
  const k0 = key[0] as string;
  const set = useCallback((d: T | ((old: T | undefined) => T | undefined)) => qc.setQueryData<T>([k0, path ?? ''], d), [qc, k0, path]);
  const failed = q.error ? (opts.why?.(q.error) ?? errorText(q.error)) : null;
  return { data: q.data, failed, error: q.error, loading: q.isPending && path !== null, fetching: q.isFetching, updatedAt: q.dataUpdatedAt || null, reload, set };
}

/** Several queries shown as one: the first error, loading until all have answered, one reload for all. */
export function useAll(...qs: Pick<ApiQuery<unknown>, 'failed' | 'loading' | 'reload'>[]) {
  const failed = qs.find((q) => q.failed)?.failed ?? null;
  const loading = qs.some((q) => q.loading);
  // a new function each render: meant for buttons and after-save calls, not for effect dependencies
  const reload = () => Promise.all(qs.map((q) => q.reload())).then(() => undefined);
  return { failed, loading, reload };
}

/**
 * Copies loaded data into editable state: `adopt` runs during render each time a new `data` object arrives
 * (react.dev: "adjusting some state when a prop changes"). With structural sharing an unchanged refetch keeps the
 * same object, so it doesn't run again; use it with { manual: true } so a background refetch can't reset a form.
 */
export function useAdopt<T>(data: T | undefined, adopt: (d: T) => void) {
  const [seen, setSeen] = useState<T | undefined>(undefined);
  if (data !== undefined && data !== seen) {
    setSeen(data);
    adopt(data);
  }
}

/** Refetch (or drop) cached GETs whose path starts with one of the prefixes. Returns when the active ones have reloaded. */
export function useInvalidate() {
  const qc = useQueryClient();
  return useCallback(
    (...prefixes: string[]) =>
      qc.invalidateQueries({
        predicate: ({ queryKey }) =>
          (queryKey[0] === 'api' || queryKey[0] === 'api-form') && typeof queryKey[1] === 'string' && prefixes.some((p) => (queryKey[1] as string).startsWith(p)),
      }),
    [qc],
  );
}
