import { join, resolve } from 'node:path';
import { testDatabaseUrl } from '../../backend/test/test-db';

/**
 * Everything the UI tests run against: their own database, ports and folders, so they never touch your dev data.
 * Override with environment variables when needed (for example E2E_DATABASE_URL on Windows with a password).
 */
export const ROOT = resolve(__dirname, '..', '..');
export const E2E = join(ROOT, 'e2e');
export const RUN = join(E2E, '.run'); // logs, uploads and pids of one run (deleted at the start of the next)

export const API_PORT = Number(process.env.E2E_API_PORT ?? 3100);
export const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3101);
export const BASE = `http://localhost:${WEB_PORT}`;
export const API = `http://127.0.0.1:${API_PORT}/api`;
export const API_LOG = join(RUN, 'api.log');

/**
 * Dropped and recreated on every run: E2E_DATABASE_URL (environment or backend/.env), else the login of
 * DATABASE_URL in backend/.env with the database ieee_e2e.
 */
export const DATABASE_URL = testDatabaseUrl('E2E_DATABASE_URL', 'ieee_e2e', 'postgresql://postgres@localhost:5432/ieee_e2e');

export const SUPER_ADMIN = '09120000000';
export const SUPER_ADMIN_EMAIL = 'admin@ieee-tabriz.ir';
const REVALIDATE_SECRET = 'e2e-revalidate-secret-0123456789abcdefghij';

/** The API's environment: test mode with fast OTP and no rate limits in the way of the tests. */
export function apiEnv(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'test', // like the API's own tests: no request throttling (rate limits have their own backend tests)
    NO_COLOR: '1',
    PORT: String(API_PORT),
    APP_URL: BASE,
    CORS_ORIGINS: BASE,
    DATABASE_URL,
    JWT_ACCESS_SECRET: 'e2e-acc-Q7vN2kLp9xR4wZ8mB3cF6hJ1sD5gT0yE',
    JWT_SIGNUP_SECRET: 'e2e-sgn-H4jK8nP2qW6eR9tY3uI7oA1sD5fG0zXc',
    OTP_SECRET: 'e2e-otp-M3bV7cX1zL5kJ9hG2fD6sA0pO4iU8yTr',
    PII_KEY: Buffer.alloc(32, 7).toString('base64'),
    COOKIE_SECURE: 'false',
    FORCE_HTTPS: 'false',
    TRUST_PROXY: 'loopback',
    ADMIN_ALLOWED_IPS: '',
    THROTTLE_LIMIT: '100000',
    LOCKOUT_MAX_FAILURES: '8', // the default: 12-admin-panel5 builds a locked account from 8 failures
    IP_BLOCK_MAX_FAILURES: '100000',
    OTP_TTL_SEC: '300',
    OTP_RESEND_SEC: '1',
    OTP_MAX_PER_HOUR: '1000',
    OTP_MAX_PER_IP_HOUR: '0', // all UI tests come from one IP
    OTP_MAX_SMS_PER_DAY: '0',
    OTP_MAX_ATTEMPTS: '5',
    SMS_DRIVER: 'console',
    MAIL_DRIVER: 'console',
    MAIL_FROM: 'IEEE Tabriz <no-reply@ieee-tabriz.ir>',
    STORAGE_DRIVER: 'local',
    LOCAL_STORAGE_DIR: join(RUN, 'uploads'),
    PRIVATE_STORAGE_DIR: join(RUN, 'private'),
    // files and payment callbacks go through the site's own /files and /api proxy: one origin, like nginx in production
    PUBLIC_FILES_URL: `${BASE}/files`,
    PAYMENT_DRIVER: 'mock',
    API_PUBLIC_URL: `${BASE}/api`,
    PAYMENT_HOLD_MIN: '15',
    VOD_DRIVER: process.env.E2E_VOD_DRIVER ?? 'local', // E2E_VOD_DRIVER=hls: the demo lessons are converted at start (needs ffmpeg)
    EARNINGS_HOLD_DAYS: '14',
    REDIS_URL: '',
    FRONTEND_REVALIDATE_URL: `http://127.0.0.1:${WEB_PORT}/api/revalidate`,
    FRONTEND_REVALIDATE_SECRET: REVALIDATE_SECRET,
    SEED_SUPER_ADMIN_PHONE: SUPER_ADMIN,
    SEED_SUPER_ADMIN_EMAIL: SUPER_ADMIN_EMAIL,
  };
}

/** The site's environment (build and start). */
export function webEnv(): NodeJS.ProcessEnv {
  return {
    NEXT_DIST_DIR: '.next-e2e',
    API_INTERNAL_URL: API,
    NEXT_PUBLIC_SITE_URL: BASE,
    REVALIDATE_SECRET,
    NEXT_TELEMETRY_DISABLED: '1',
    PORT: String(WEB_PORT),
  };
}

export { REVALIDATE_SECRET };
