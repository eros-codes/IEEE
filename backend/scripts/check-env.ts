/**
 * Validates an env file with the same rules the API uses at startup, without starting it.
 *   npm run env:check -w backend                       → checks .env
 *   npm run env:check -w backend -- .env.production    → checks another file
 * Prints only variable names and problems, never values.
 */
import { config } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { SECRET_KEYS, validateEnv } from '../src/config/env';

const file = resolve(__dirname, '..', process.argv[2] ?? '.env');
if (!existsSync(file)) {
  console.error(`✗ ${file} not found (create it: npm run env:init -w backend)`);
  process.exit(1);
}
const parsed = config({ path: file, processEnv: {}, quiet: true }).parsed ?? {};
try {
  const env = validateEnv(parsed);
  console.log(`✓ ${file}: valid for NODE_ENV=${env.NODE_ENV}${env.NODE_ENV === 'production' ? ` (APP_STAGE=${env.APP_STAGE})` : ''}`);
  const warn: string[] = [];
  if (env.NODE_ENV !== 'production') warn.push('not production: console SMS/mail and the mock gateway are allowed here');
  if (env.APP_STAGE === 'staging') {
    if (env.SMS_DRIVER === 'console') warn.push('staging: SMS codes are only logged (ops/ieee otp shows them)');
    if (env.MAIL_DRIVER === 'console') warn.push('staging: e-mails are only logged');
    if (env.PAYMENT_DRIVER !== 'zarinpal') warn.push(`staging: PAYMENT_DRIVER=${env.PAYMENT_DRIVER}, no real money moves; wipe the database before launch`);
  }
  if (!env.REDIS_URL) warn.push('REDIS_URL empty: background jobs run in the API process and rate limits are per process');
  if (!env.FRONTEND_REVALIDATE_URL) warn.push('FRONTEND_REVALIDATE_URL empty: the site is not told about admin changes (pages refresh only on their timer)');
  if (!env.SECURITY_ALERT_EMAIL) warn.push('SECURITY_ALERT_EMAIL empty: nobody is emailed when an account gets locked');
  if (!env.ADMIN_ALLOWED_IPS) warn.push('ADMIN_ALLOWED_IPS empty: the admin API is reachable from anywhere (still needs login + permission)');
  for (const w of warn) console.log(`  ! ${w}`);
  console.log(`  secrets present: ${SECRET_KEYS.filter((k) => parsed[k]).join(', ')}`);
} catch (e) {
  console.error(`✗ ${(e as Error).message}`);
  process.exit(1);
}
