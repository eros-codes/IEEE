#!/usr/bin/env node
/**
 * Creates backend/.env from .env.example with fresh random secrets.
 *   npm run env:init -w backend            → .env for development
 *   npm run env:init -w backend -- --prod  → .env.production (production defaults, you fill in the rest)
 *   … --prod --domain example.ir [--api-domain api.example.ir] [--out /etc/ieee/api.env]   (used by ops/ieee)
 * Never overwrites an existing file (delete it yourself if you really want new secrets — encrypted
 * national codes can only be read with the PII_KEY they were written with).
 */
const { randomBytes } = require('node:crypto');
const { existsSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const prod = process.argv.includes('--prod');
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const domain = arg('--domain') ?? 'ieee-tabriz.ir';
const apiDomain = arg('--api-domain') ?? `api.${domain}`;
if (![domain, apiDomain].every((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d))) {
  console.error(`not a domain name: ${domain} / ${apiDomain}`);
  process.exit(1);
}
const dir = join(__dirname, '..');
const out = arg('--out') ?? join(dir, prod ? '.env.production' : '.env');
if (existsSync(out)) {
  console.error(`${out} already exists — not touching it.`);
  process.exit(1);
}
const secret = () => randomBytes(36).toString('base64url'); // 48 chars
let env = readFileSync(join(dir, '.env.example'), 'utf8')
  .replace(/^JWT_ACCESS_SECRET=.*$/m, `JWT_ACCESS_SECRET=${secret()}`)
  .replace(/^JWT_SIGNUP_SECRET=.*$/m, `JWT_SIGNUP_SECRET=${secret()}`)
  .replace(/^OTP_SECRET=.*$/m, `OTP_SECRET=${secret()}`)
  .replace(/^PII_KEY=.*$/m, `PII_KEY=${randomBytes(32).toString('base64')}`)
  .replace(/^FRONTEND_REVALIDATE_SECRET=.*$/m, `FRONTEND_REVALIDATE_SECRET=${secret()}`);
if (prod) {
  const set = (k, v) => (env = new RegExp(`^#? ?${k}=.*$`, 'm').test(env) ? env.replace(new RegExp(`^#? ?${k}=.*$`, 'm'), `${k}=${v}`) : `${env}\n${k}=${v}`);
  set('NODE_ENV', 'production');
  set('APP_URL', `https://${domain}`);
  set('CORS_ORIGINS', `https://${domain}`); // the site also serves /teach and /admin
  set('API_PUBLIC_URL', `https://${apiDomain}/api`);
  set('PUBLIC_FILES_URL', `https://${apiDomain}/files`);
  set('DATABASE_URL', 'postgresql://ieee_app:APP_DB_PASSWORD@localhost:5432/ieee_site');
  set('COOKIE_SECURE', 'true');
  set('SMS_DRIVER', 'smsir');
  set('MAIL_DRIVER', 'smtp');
  set('PAYMENT_DRIVER', 'zarinpal');
  set('VOD_DRIVER', 'hls'); // the example's local (plain MP4) is refused in production
  set('REDIS_URL', 'redis://127.0.0.1:6379');
  set('FRONTEND_REVALIDATE_URL', 'http://127.0.0.1:3001/api/revalidate');
}
writeFileSync(out, env, { mode: 0o600 });
console.log(`wrote ${out} with new random secrets.`);
console.log('Now edit DATABASE_URL (and in production the SMS / mail / Zarinpal settings), then: npm run env:check -w backend');
console.log('FRONTEND_REVALIDATE_SECRET goes into the Next app as REVALIDATE_SECRET (same value).');
console.log('Keep a copy of PII_KEY somewhere safe (password manager). Without it, encrypted national codes are lost.');
