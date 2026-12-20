/**
 * Browser-side API client (Client Components only).
 *
 * - The site and the API share one origin (/api is proxied), so the httpOnly auth cookies travel by themselves.
 * - On 401 it calls POST /api/auth/refresh once (shared by parallel requests) and repeats the request.
 * - The backend refuses POST/PUT/PATCH/DELETE without `X-CSRF-Token`. The token comes back from
 *   login / register / refresh / GET /auth/me; we keep it in memory and fall back to the readable csrf cookie.
 * - Errors become ApiError with the backend's stable `code` and its Persian `message`.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }

  /** `field` of a 400 from the profile/residence services ({ details: { field } }). */
  get field(): string | undefined {
    const d = this.details as { field?: unknown } | undefined;
    return typeof d?.field === 'string' ? d.field : undefined;
  }

  /** Seconds to wait, for 429s that say so. */
  get retryAfter(): number | undefined {
    const d = this.details as { retryAfter?: unknown } | undefined;
    return typeof d?.retryAfter === 'number' ? d.retryAfter : undefined;
  }
}

const BASE = '/api';
const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
let csrf: string | null = null;
let refreshing: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

export const CSRF_COOKIE = /(?:^|;\s*)(?:__Host-)?csrf_token=([^;]+)/;
const cookieToken = () => (typeof document === 'undefined' ? null : (document.cookie.match(CSRF_COOKIE)?.[1] ?? null));
/** A session cookie exists, so it's worth asking /auth/me (it may still have expired). */
export const maybeLoggedIn = () => !!cookieToken();

const remember = (body: unknown) => {
  const t = (body as { csrfToken?: unknown } | null)?.csrfToken;
  if (typeof t === 'string') csrf = t;
};

/** Forget the in-memory token (after logout or a dead session). */
export const forgetSession = () => {
  csrf = null;
};

/** AuthContext listens to this to drop the user when a refresh fails mid-session. */
export function onSessionLost(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

function tokenHeader(): Record<string, string> {
  const t = csrf ?? cookieToken();
  return t ? { 'X-CSRF-Token': t } : {};
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * One refresh round. 409 refresh_raced = another tab of this browser refreshed the same session a moment ago:
 * the browser already holds (or is about to hold) its new cookie, so try again shortly instead of logging out.
 */
async function refreshOnce(tries = 0): Promise<boolean> {
  let r: Response;
  try {
    r = await fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'same-origin', headers: tokenHeader() });
  } catch {
    return false; // offline: keep the session, the next request tries again
  }
  if (r.ok) {
    remember(await r.json().catch(() => null));
    return true;
  }
  if (r.status === 409 && tries < 3 && (await r.json().catch(() => null))?.code === 'refresh_raced') {
    await sleep(300 * (tries + 1));
    return refreshOnce(tries + 1);
  }
  forgetSession();
  listeners.forEach((fn) => fn());
  return false;
}

async function refresh(): Promise<boolean> {
  refreshing ??= refreshOnce().finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

const NO_REFRESH = /^\/auth\/(otp\/|login|register|refresh|logout|password\/reset)/;
const NETWORK_ERROR = 'ارتباط با سرور برقرار نشد؛ اینترنت را بررسی کنید و دوباره امتحان کنید';

type Init = Omit<RequestInit, 'body'> & { json?: unknown; body?: BodyInit; signal?: AbortSignal };

export async function api<T>(path: string, init: Init = {}, retry = true): Promise<T> {
  const { json, headers, ...rest } = init;
  const method = (rest.method ?? (json !== undefined ? 'POST' : 'GET')).toUpperCase();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      credentials: 'same-origin',
      ...rest,
      method,
      headers: {
        Accept: 'application/json',
        ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(UNSAFE.has(method) ? tokenHeader() : {}),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'network_error', NETWORK_ERROR);
  }

  // expired access token: refresh once, then repeat. The sign-in endpoints answer 401 for a wrong password, not for an old token.
  if (res.status === 401 && retry && !NO_REFRESH.test(path)) {
    if (await refresh()) return api<T>(path, init, false);
  }

  const body = res.status === 204 ? null : await res.json().catch(() => null);

  // token lost (new tab, cleared memory): fetch it once and try again
  if (res.status === 403 && body?.code === 'csrf_failed' && retry) {
    const me = await fetch(`${BASE}/auth/me`, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    remember(me);
    if (csrf) return api<T>(path, init, false);
  }

  if (!res.ok) {
    const message = typeof body?.message === 'string' ? body.message : res.status >= 500 ? 'خطای سرور؛ کمی بعد دوباره امتحان کنید' : 'درخواست انجام نشد';
    throw new ApiError(res.status, body?.code ?? `http_${res.status}`, message, body?.details);
  }
  remember(body);
  if (path === '/auth/logout') forgetSession();
  return body as T;
}

/**
 * A file from the API (an image, a ZIP) as a Blob: same session handling as api() (an expired token is refreshed
 * once), and an error from the API comes back as an ApiError with its message.
 */
export async function apiBlob(path: string, init: { method?: string; json?: unknown; signal?: AbortSignal } = {}, retry = true): Promise<Blob> {
  const method = (init.method ?? (init.json !== undefined ? 'POST' : 'GET')).toUpperCase();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      credentials: 'same-origin',
      method,
      signal: init.signal,
      headers: { ...(init.json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(UNSAFE.has(method) ? tokenHeader() : {}) },
      body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'network_error', NETWORK_ERROR);
  }
  if (res.status === 401 && retry && (await refresh())) return apiBlob(path, init, false);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, body?.code ?? `http_${res.status}`, typeof body?.message === 'string' ? body.message : 'دریافت فایل انجام نشد');
  }
  return res.blob();
}

/** Save a Blob as a file (a download the browser shows). */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** First readable message for a form: a field error from class-validator, or the API's own message. */
export function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'validation_failed' && Array.isArray(e.details) && typeof e.details[0] === 'string') return e.details[0];
    return e.message;
  }
  return 'خطای غیرمنتظره؛ دوباره امتحان کنید';
}

/**
 * A multipart upload (one file as "file", or several as "files" for the gallery) with progress, for big files such as lesson videos: fetch can't report upload
 * progress, XMLHttpRequest can. Same session handling as api(): one refresh on 401, CSRF header, ApiError on failure.
 * `signal` cancels it (rejects with an AbortError).
 */
export function upload<T>(path: string, file: File | File[], opts: { onProgress?: (fraction: number) => void; signal?: AbortSignal } = {}, retry = true): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}${path}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    for (const [k, v] of Object.entries(tokenHeader())) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && opts.onProgress?.(e.loaded / e.total);
    const abort = () => xhr.abort();
    opts.signal?.addEventListener('abort', abort, { once: true });
    xhr.onabort = () => reject(new DOMException('aborted', 'AbortError'));
    xhr.onerror = () => reject(new ApiError(0, 'network_error', NETWORK_ERROR));
    xhr.onload = async () => {
      opts.signal?.removeEventListener('abort', abort);
      let body: { code?: string; message?: string; details?: unknown } | null = null;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        /* not JSON (e.g. a proxy error page) */
      }
      if (xhr.status === 401 && retry && (await refresh())) return upload<T>(path, file, opts, false).then(resolve, reject);
      if (xhr.status === 413) return reject(new ApiError(413, 'file_too_large', 'حجم فایل بیش از حد مجاز است'));
      if (xhr.status < 200 || xhr.status >= 300) {
        const message = typeof body?.message === 'string' ? body.message : xhr.status >= 500 ? 'خطای سرور؛ کمی بعد دوباره امتحان کنید' : 'آپلود انجام نشد';
        return reject(new ApiError(xhr.status, body?.code ?? `http_${xhr.status}`, message, body?.details));
      }
      resolve(body as T);
    };
    const fd = new FormData();
    if (Array.isArray(file)) for (const f of file) fd.append('files', f);
    else fd.append('file', file);
    xhr.send(fd);
  });
}
