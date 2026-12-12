#!/usr/bin/env node
/**
 * Looks for leaked secrets in the WHOLE git history (every commit of every branch), not just the current files:
 * a key that was committed once and deleted later is still in the history and must be treated as leaked.
 *
 *   npm run security:secrets -w backend
 *
 * Exit code 1 when something suspicious is found. Known test-only values (test/, e2e/, `tst-`/`e2e-` secrets)
 * are skipped. If it finds a real key: revoke/rotate it at the provider first, then clean the history.
 */
const { execFileSync } = require('node:child_process');

const RULES = [
  ['private key', /-----BEGIN (RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/],
  ['AWS / Arvan S3 access key', /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{50,}\b/],
  ['Slack token', /\bxox[abpr]-[A-Za-z0-9-]{10,}\b/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Zarinpal merchant id', /\bZARINPAL_MERCHANT_ID\s*[=:]\s*['"]?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i],
  // placeholders like <APP_PW>, YOUR_PASSWORD or Persian text are documentation, not secrets
  // a $VAR / ${VAR} reference (CI, shell, compose) names a secret kept elsewhere; it isn't one
  ['database URL with password', /postgres(ql)?:\/\/[^:\s/@'"]+:(?!YOUR_PASSWORD|APP_DB_PASSWORD|postgres@|ieee@|x@|<|\$)[A-Za-z0-9!#$%&*+.=?^_~-]{4,}@/],
  ['redis URL with password', /rediss?:\/\/[^\s'"]*:[^@\s'"]{6,}@/],
  [
    'secret in env syntax',
    /^\+\s*(JWT_ACCESS_SECRET|JWT_SIGNUP_SECRET|OTP_SECRET|PII_KEY|SMTP_PASS|S3_SECRET_KEY|S3_ACCESS_KEY|SMSIR_API_KEY|MELIPAYAMAK_API_KEY|ARVAN_API_KEY|FRONTEND_REVALIDATE_SECRET|REVALIDATE_SECRET)\s*=\s*\S{8,}/,
  ],
];
const SKIP_FILE = /(^|\/)(test|e2e)\/|package-lock\.json$|\.example$|SECURITY\.md$|scan-secrets\.js$/;
const SKIP_LINE = /\b(tst|e2e)-[a-z]{2,3}-|minioadmin/;
// reviewed and harmless. AppPw4471xQz: example password of the throw-away ieee_test database in an old README
// (removed in v15) — it must never be used on a real server.
const ALLOW = ['AppPw4471xQz'];

const log = execFileSync('git', ['log', '--all', '-p', '--no-color', '--format=@@commit %H %an %ad'], { maxBuffer: 1 << 30, encoding: 'utf8' });
let commit = '';
let file = '';
const hits = [];
for (const line of log.split('\n')) {
  if (line.startsWith('@@commit ')) commit = line.slice(9, 17);
  else if (line.startsWith('+++ b/')) file = line.slice(6);
  else if (line.startsWith('+') && !line.startsWith('+++') && !SKIP_FILE.test(file) && !SKIP_LINE.test(line) && !ALLOW.some((a) => line.includes(a))) {
    for (const [name, re] of RULES) if (re.test(line)) hits.push(`${commit}  ${file}  ${name}: ${line.slice(1, 120).trim()}`);
  }
}
const files = execFileSync('git', ['log', '--all', '--name-only', '--format='], { encoding: 'utf8' }).split('\n');
for (const f of new Set(files)) if (/(^|\/)\.env(\.(?!example$)[^/]*)?$|\.(pem|key|p12|pfx)$|id_rsa/.test(f)) hits.push(`(history)  ${f}  secret file was committed`);

if (hits.length) {
  console.error(`Possible secrets in git history (${hits.length}):\n${hits.join('\n')}`);
  console.error('\nRotate every real one at its provider, then remove it from history (git filter-repo) and force-push.');
  process.exit(1);
}
console.log(`git history scanned (${log.split('\n@@commit ').length} commits): no secrets found.`);
