#!/usr/bin/env node
/**
 * Reads and edits KEY=value env files in place (used by ops/ieee; no secret ever goes through the command line).
 *
 *   envfile.js get  <file> KEY            → prints the value (empty if missing)
 *   envfile.js set  <file> KEY [VALUE]    → sets KEY; without VALUE it is read from stdin (for secrets)
 *   envfile.js keys <file>                → the names that have a value (never the values)
 *
 * `set` replaces an existing line (also a commented-out `# KEY=` one) or appends a new line, keeps the file's mode and owner,
 * and writes through a temporary file so a half-written env file can't happen.
 */
const { readFileSync, writeFileSync, renameSync, statSync, existsSync, chownSync } = require('node:fs');

const [cmd, file, key, ...rest] = process.argv.slice(2);
if (!cmd || !file) {
  console.error('usage: envfile.js get|set|keys <file> [KEY] [VALUE]');
  process.exit(2);
}
const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
const esc = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

if (cmd === 'get') {
  const m = text.match(new RegExp(`^${esc(key)}=(.*)$`, 'm'));
  process.stdout.write(m ? m[1].replace(/^(['"])(.*)\1$/, '$2') : '');
} else if (cmd === 'keys') {
  for (const m of text.matchAll(/^([A-Z0-9_]+)=(.+)$/gm)) console.log(m[1]);
} else if (cmd === 'set') {
  if (!/^[A-Z0-9_]+$/.test(key ?? '')) {
    console.error(`not a variable name: ${key}`);
    process.exit(2);
  }
  const value = rest.length ? rest.join(' ') : readFileSync(0, 'utf8').replace(/\r?\n$/, '');
  if (/[\r\n]/.test(value)) {
    console.error('a value can not span lines');
    process.exit(2);
  }
  const line = `${key}=${value}`;
  const live = new RegExp(`^${esc(key)}=.*$`, 'm');
  const commented = new RegExp(`^# ?${esc(key)}=.*$`, 'm');
  let out;
  if (live.test(text)) out = text.replace(live, () => line);
  else if (commented.test(text)) out = text.replace(commented, () => line);
  else out = `${text}${text && !text.endsWith('\n') ? '\n' : ''}${line}\n`;
  const st = existsSync(file) ? statSync(file) : null;
  writeFileSync(`${file}.tmp`, out, { mode: st ? st.mode & 0o777 : 0o600 });
  if (st) chownSync(`${file}.tmp`, st.uid, st.gid); // keeps root:ieee 640
  renameSync(`${file}.tmp`, file);
} else {
  console.error(`unknown command: ${cmd}`);
  process.exit(2);
}
