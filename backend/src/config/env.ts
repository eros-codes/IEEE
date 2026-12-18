import { z } from 'zod';

/** values copied from .env.example or typed as placeholders — refused for every secret */
const PLACEHOLDER = /change[-_ ]?me|replace[-_ ]?me|your[-_ ]|example|secret{1,}$|^x+$|^(.)\1+$|password|123456|todo/i;
const secret = (min: number) =>
  z
    .string()
    .min(min, `must be at least ${min} characters (openssl rand -base64 48)`)
    .refine((v) => !PLACEHOLDER.test(v), 'looks like a placeholder; generate a real one (openssl rand -base64 48)')
    .refine((v) => new Set(v).size >= 12, 'too little variety; generate a random one (openssl rand -base64 48)');

const bool = z
  .enum(['true', 'false', '1', '0'])
  .default('false')
  .transform((v) => v === 'true' || v === '1');

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    // staging: a production server the team tries before launch. Everything production enforces stays on (https,
    // secure cookies, restricted DB role, encrypted video, no Swagger) except three things that need contracts the
    // branch gets only after the site is online: SMS and mail may be console (codes go to the log: `ieee otp`), and
    // payments may be mock or zarinpal_sandbox (no real money). The site shows a "test version" bar and isn't indexed.
    APP_STAGE: z.enum(['production', 'staging']).default('production'),
    PORT: z.coerce.number().int().default(3000),
    LOG_FORMAT: z.enum(['json', 'text']).optional(), // default: json in production (one object per line, with the request id), text otherwise
    ACCESS_LOG: z
      .enum(['true', 'false', '1', '0'])
      .optional()
      .transform((v) => v === undefined || v === 'true' || v === '1'), // one line per request (method, path, status, ms); on by default
    APP_URL: z.string().url().default('http://localhost:3001'), // public site origin (links in SMS/email, payment return)
    CORS_ORIGINS: z.string().default('http://localhost:3001'), // the site (Next.js), which also serves the admin panel at /admin
    DATABASE_URL: z.string().min(1),

    JWT_ACCESS_SECRET: secret(32),
    JWT_SIGNUP_SECRET: secret(32),
    OTP_SECRET: secret(32), // HMAC key for OTP, refresh, invite and CSRF token hashes
    PII_KEY: z.string().refine((v) => Buffer.from(v, 'base64').length === 32, 'PII_KEY must be 32 bytes, base64 (openssl rand -base64 32)'), // national code / passport / IBAN
    ACCESS_TOKEN_TTL_MIN: z.coerce.number().int().default(15),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().default(30),
    COOKIE_SECURE: bool, // Secure cookies + __Host-/__Secure- names (needs HTTPS)
    COOKIE_DOMAIN: z.string().optional(), // only if the API and the site are on different subdomains of one domain

    // ── transport & request hardening ──
    FORCE_HTTPS: z.enum(['true', 'false', '1', '0']).optional(), // default: on in production. http GET → 308 to https, other methods → 403; adds HSTS
    TRUST_PROXY: z.string().default('loopback'), // whose X-Forwarded-* to believe: 'loopback' (nginx on this machine), a number of hops, or IPs/CIDRs
    ADMIN_ALLOWED_IPS: z.string().default(''), // optional: comma-separated IPs/CIDRs allowed on /api/admin/* (empty = anywhere, still needs permissions)
    BODY_LIMIT: z.string().default('1mb'), // JSON / form bodies (files go through multipart and have their own limits)
    THROTTLE_LIMIT: z.coerce.number().int().min(10).default(120), // requests per minute per IP, all routes

    // ── lockouts (counted from security_events, so they work across restarts and instances) ──
    LOCKOUT_MAX_FAILURES: z.coerce.number().int().min(3).max(50).default(8), // wrong password/OTP per account …
    LOCKOUT_WINDOW_MIN: z.coerce.number().int().min(1).max(1440).default(15), // … within this many minutes → locked for the same time
    IP_BLOCK_MAX_FAILURES: z.coerce.number().int().min(5).max(100000).default(40), // failures from one IP across accounts in the window
    SECURITY_ALERT_EMAIL: z.string().email().optional(), // gets an email when an account is locked or an IP is blocked

    OTP_TTL_SEC: z.coerce.number().int().default(120),
    OTP_RESEND_SEC: z.coerce.number().int().default(60),
    OTP_MAX_PER_HOUR: z.coerce.number().int().default(5),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().default(5),
    OTP_MAX_PER_IP_HOUR: z.coerce.number().int().min(0).default(20), // SMS codes one IP may ask for per hour (0 = no limit)
    OTP_MAX_SMS_PER_DAY: z.coerce.number().int().min(0).default(2000), // SMS codes of the whole site per 24h (cost ceiling; 0 = no limit)

    SMS_DRIVER: z.enum(['console', 'melipayamak', 'smsir']).default('console'),
    MELIPAYAMAK_API_KEY: z.string().optional(), // REST console key (console.melipayamak.com)
    MELIPAYAMAK_OTP_BODY_ID: z.string().optional(), // shared-line pattern id for OTP
    SMSIR_API_KEY: z.string().optional(),
    SMSIR_OTP_TEMPLATE_ID: z.string().optional(),
    SMSIR_LINE_NUMBER: z.string().optional(),

    MAIL_DRIVER: z.enum(['console', 'smtp']).default('console'),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().default(587),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    MAIL_FROM: z.string().default('IEEE Tabriz <no-reply@ieee-tabriz.ir>'),

    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    LOCAL_STORAGE_DIR: z.string().default('./uploads'),
    PUBLIC_FILES_URL: z.string().default('http://localhost:3000/files'), // base URL files are served from
    S3_ENDPOINT: z.string().optional(), // e.g. https://s3.ir-thr-at1.arvanstorage.ir
    S3_REGION: z.string().default('default'),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY: z.string().optional(),
    S3_SECRET_KEY: z.string().optional(),
    S3_FORCE_PATH_STYLE: bool,

    API_PUBLIC_URL: z.string().url().default('http://localhost:3000/api'), // how the outside world reaches this API (gateway callback)
    PAYMENT_DRIVER: z.enum(['mock', 'zarinpal', 'zarinpal_sandbox']).default('mock'),
    ZARINPAL_MERCHANT_ID: z.string().optional(),
    PAYMENT_HOLD_MIN: z.coerce.number().int().min(5).max(120).default(15), // seat kept while the user is on the gateway
    PRIVATE_STORAGE_DIR: z.string().default('./private'), // course videos & sources; never served statically
    // hls: lessons converted here (ffmpeg) to encrypted HLS (AES-128, 360p/720p/1080p), the key only from the API to an
    // open playback session; the production default. local: the MP4 itself, streamed (development). arvan: Arvan VOD.
    VOD_DRIVER: z.enum(['local', 'hls', 'arvan']).optional(),
    FFMPEG_PATH: z.string().default('ffmpeg'),
    FFPROBE_PATH: z.string().default('ffprobe'),
    ARVAN_API_KEY: z.string().optional(), // "Apikey xxxxxxxx-…" from the Arvan panel (with or without the "Apikey " prefix)
    ARVAN_VOD_CHANNEL_ID: z.string().optional(),
    EARNINGS_HOLD_DAYS: z.coerce.number().int().min(0).max(90).default(14), // instructor share becomes payable after the refund window
    REDIS_URL: z.string().optional(), // redis://localhost:6379 — background jobs (image resizing). Unset = jobs run inside the request process
    QUEUE_WORKER: z
      .enum(['true', 'false', '1', '0'])
      .default('true')
      .transform((v) => v === 'true' || v === '1'), // false on API-only instances when a separate worker runs

    // Next.js site (ISR): after admin changes to public content the API tells Next which cache tags to rebuild.
    // e.g. http://127.0.0.1:3001/api/revalidate (internal address is fine). Unset = no notifications.
    FRONTEND_REVALIDATE_URL: z.string().url().optional(),
    FRONTEND_REVALIDATE_SECRET: z.string().optional(), // shared with the Next app; signs each notification (HMAC-SHA256)

    SEED_SUPER_ADMIN_PHONE: z.string().optional(),
    SEED_SUPER_ADMIN_EMAIL: z.string().optional(),
  })
  .transform((e) => ({ ...e, VOD_DRIVER: e.VOD_DRIVER ?? (e.NODE_ENV === 'production' ? 'hls' : 'local') }))
  .superRefine((e, ctx) => {
    if (e.APP_STAGE === 'staging' && e.NODE_ENV !== 'production')
      ctx.addIssue({ code: 'custom', path: ['APP_STAGE'], message: 'APP_STAGE=staging is a production server for the team: it needs NODE_ENV=production' });
    const need = (cond: boolean, keys: (keyof typeof e)[]) => {
      if (!cond) return;
      for (const k of keys) if (!e[k]) ctx.addIssue({ code: 'custom', path: [k], message: `${k} is required` });
    };
    need(e.SMS_DRIVER === 'melipayamak', ['MELIPAYAMAK_API_KEY', 'MELIPAYAMAK_OTP_BODY_ID']);
    need(e.SMS_DRIVER === 'smsir', ['SMSIR_API_KEY', 'SMSIR_OTP_TEMPLATE_ID']);
    need(e.MAIL_DRIVER === 'smtp', ['SMTP_HOST']);
    need(e.PAYMENT_DRIVER !== 'mock', ['ZARINPAL_MERCHANT_ID']);
    need(e.VOD_DRIVER === 'arvan', ['ARVAN_API_KEY', 'ARVAN_VOD_CHANNEL_ID']);
    need(e.STORAGE_DRIVER === 's3', ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY', 'S3_SECRET_KEY']);
    need(!!e.FRONTEND_REVALIDATE_URL, ['FRONTEND_REVALIDATE_SECRET']);
    if (e.FRONTEND_REVALIDATE_SECRET && e.FRONTEND_REVALIDATE_SECRET.length < 32)
      ctx.addIssue({ code: 'custom', path: ['FRONTEND_REVALIDATE_SECRET'], message: 'FRONTEND_REVALIDATE_SECRET must be at least 32 characters' });
    const secrets = ['JWT_ACCESS_SECRET', 'JWT_SIGNUP_SECRET', 'OTP_SECRET', 'PII_KEY'] as const;
    for (const [i, a] of secrets.entries())
      for (const b of secrets.slice(i + 1)) if (e[a] && e[a] === e[b]) ctx.addIssue({ code: 'custom', path: [b], message: `${b} must differ from ${a}` });
    if (Buffer.from(e.PII_KEY, 'base64').every((x) => x === 0))
      ctx.addIssue({ code: 'custom', path: ['PII_KEY'], message: 'PII_KEY is all zeros; generate one (openssl rand -base64 32)' });
    if (e.NODE_ENV === 'production') {
      const https = (k: keyof typeof e, v = e[k]) => {
        for (const u of String(v ?? '')
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean))
          if (!/^https:\/\//.test(u)) ctx.addIssue({ code: 'custom', path: [k], message: `${k} must use https:// in production (${u})` });
      };
      https('APP_URL');
      https('API_PUBLIC_URL');
      https('PUBLIC_FILES_URL');
      https('CORS_ORIGINS');
      // the revalidate call may stay on the machine (http://127.0.0.1…); anything else must be https
      if (e.FRONTEND_REVALIDATE_URL && !/^https:\/\//.test(e.FRONTEND_REVALIDATE_URL) && !/^http:\/\/(127\.0\.0\.1|localhost|\[::1\])[:/]/.test(e.FRONTEND_REVALIDATE_URL))
        ctx.addIssue({ code: 'custom', path: ['FRONTEND_REVALIDATE_URL'], message: 'FRONTEND_REVALIDATE_URL must use https:// unless it points at this machine' });
      if (/\*/.test(e.CORS_ORIGINS)) ctx.addIssue({ code: 'custom', path: ['CORS_ORIGINS'], message: 'no wildcards in CORS_ORIGINS' });
      // the plain MP4 is a file anyone with the link downloads whole: production plays encrypted HLS (or Arvan)
      if (e.VOD_DRIVER === 'local')
        ctx.addIssue({ code: 'custom', path: ['VOD_DRIVER'], message: 'VOD_DRIVER=local serves the plain MP4; use hls (needs ffmpeg) or arvan in production' });
      if (e.FORCE_HTTPS === 'false' || e.FORCE_HTTPS === '0') ctx.addIssue({ code: 'custom', path: ['FORCE_HTTPS'], message: 'FORCE_HTTPS cannot be off in production' });
      const staging = e.APP_STAGE === 'staging';
      if (e.MAIL_DRIVER === 'console' && !staging)
        ctx.addIssue({ code: 'custom', path: ['MAIL_DRIVER'], message: 'console mail driver is not allowed in production (codes would only be logged)' });
      if (/\/\/(postgres|root|admin):(postgres|root|admin|password)?@/i.test(e.DATABASE_URL))
        ctx.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'use the restricted app role (database/security/db-hardening.sql), not a default superuser login' });
      if (e.SMS_DRIVER === 'console' && !staging)
        ctx.addIssue({ code: 'custom', path: ['SMS_DRIVER'], message: 'console SMS driver is not allowed in production (APP_STAGE=staging allows it)' });
      if (e.PAYMENT_DRIVER !== 'zarinpal' && !staging)
        ctx.addIssue({ code: 'custom', path: ['PAYMENT_DRIVER'], message: 'production needs PAYMENT_DRIVER=zarinpal (APP_STAGE=staging allows mock or zarinpal_sandbox)' });
      if (!e.COOKIE_SECURE) ctx.addIssue({ code: 'custom', path: ['COOKIE_SECURE'], message: 'COOKIE_SECURE must be true in production' });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Env names that are secrets: never logged, never sent to the client. */
export const SECRET_KEYS = [
  'DATABASE_URL',
  'JWT_ACCESS_SECRET',
  'JWT_SIGNUP_SECRET',
  'OTP_SECRET',
  'PII_KEY',
  'MELIPAYAMAK_API_KEY',
  'SMSIR_API_KEY',
  'SMTP_PASS',
  'S3_SECRET_KEY',
  'S3_ACCESS_KEY',
  'ZARINPAL_MERCHANT_ID',
  'ARVAN_API_KEY',
  'REDIS_URL',
  'FRONTEND_REVALIDATE_SECRET',
] as const;

/** localhost / 127.x / ::1 — a development machine, not a server people visit. */
const LOCAL_URL = /^https?:\/\/(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?(\/|$)/i;

/** Keys where an empty value means something of its own (and isn't the same as leaving the line out). */
const EMPTY_IS_A_VALUE = new Set(['TRUST_PROXY', 'ADMIN_ALLOWED_IPS']);

/**
 * `KEY=` with nothing after it (as `.env.example` and `env:init` leave the optional settings) means "not set": the
 * default applies, an optional URL isn't checked, and a number isn't read as 0 (which would turn a limit off).
 */
export function dropEmpty(raw: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(raw).filter(([k, v]) => !(typeof v === 'string' && v.trim() === '' && !EMPTY_IS_A_VALUE.has(k))));
}

export function validateEnv(input: Record<string, unknown>): Env {
  const raw = dropEmpty(input);
  const r = envSchema.safeParse(raw);
  const issues = r.success ? [] : r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  // a server whose NODE_ENV was simply forgotten would run in development mode: Swagger on, mock payments,
  // codes only in the log. NODE_ENV defaults to development only on a developer's own machine.
  const appUrl = typeof raw.APP_URL === 'string' && raw.APP_URL ? raw.APP_URL : 'http://localhost:3001';
  if (!raw.NODE_ENV && !LOCAL_URL.test(appUrl))
    issues.push({ path: 'NODE_ENV', message: 'not set, but APP_URL is not a local address: set NODE_ENV=production on a server (or NODE_ENV=development on purpose)' });
  if (!r.success || issues.length) {
    // names and reasons only — never the values, which may be secrets
    const msg = issues.map((i) => `  - ${i.path}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment:\n${msg}`);
  }
  return r.data;
}
