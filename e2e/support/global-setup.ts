import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { closeDb, exec, pgConfig } from './db';
import { API, API_LOG, BASE, DATABASE_URL, E2E, ROOT, RUN, apiEnv, webEnv } from './env';
import { prepareContent, preparePeople } from './fixtures';

const BACKEND = join(ROOT, 'backend');
const FRONTEND = join(ROOT, 'frontend');
const skip = (process.env.E2E_SKIP_BUILD ?? '').split(',').map((s) => s.trim());
const bin = (pkg: string, from: string) => require.resolve(pkg, { paths: [from, ROOT] });

function log(msg: string) {
  console.log(`[e2e] ${msg}`);
}

/** node <script> with the given env; inherits stdout so build errors are visible. */
function run(script: string, args: string[], cwd: string, env: NodeJS.ProcessEnv, quiet = false) {
  execFileSync(process.execPath, [script, ...args], { cwd, env: { ...process.env, ...env }, stdio: quiet ? 'pipe' : 'inherit' });
}

async function freshDatabase() {
  const cfg = pgConfig(DATABASE_URL);
  if (!/e2e|test/i.test(cfg.database)) throw new Error(`E2E_DATABASE_URL must name a test database (got "${cfg.database}"): it is dropped on every run`);
  const admin = new Client(pgConfig(DATABASE_URL, 'postgres'));
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS "${cfg.database}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${cfg.database}"`);
  await admin.end();
  const db = new Client(cfg);
  await db.connect();
  const dir = join(BACKEND, 'prisma', 'migrations');
  for (const m of readdirSync(dir)
    .filter((d) => /^\d+_/.test(d))
    .sort()) {
    // by name as text, like `prisma migrate deploy` (the names are zero-padded)
    await db.query(readFileSync(join(dir, m, 'migration.sql'), 'utf8'));
  }
  await db.end();
}

function prismaScript(name: string, args: string[] = []) {
  run(bin('ts-node/dist/bin.js', BACKEND), ['-T', `prisma/${name}.ts`, ...args], BACKEND, apiEnv(), true);
}
/**
 * The tests' made-up content (fixtures/seed): never part of the site, so it lives here and not in backend/prisma.
 * Run with the backend's tsconfig, like its own scripts (the generated Prisma client needs its module settings).
 */
function fixtureScript(name: string, args: string[] = []) {
  run(bin('ts-node/dist/bin.js', BACKEND), ['-T', '-P', join(BACKEND, 'tsconfig.json'), join(E2E, 'fixtures', 'seed', `${name}.ts`), ...args], BACKEND, apiEnv(), true);
}

async function waitFor(url: string, what: string, child: ReturnType<typeof spawn>, seconds = 90) {
  for (let i = 0; i < seconds * 4; i++) {
    if (child.exitCode !== null) throw new Error(`${what} exited (code ${child.exitCode}); see ${join(RUN, what + '.log')}`);
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`${what} did not answer at ${url} within ${seconds}s; see ${join(RUN, what + '.log')}`);
}

function start(name: string, script: string, args: string[], cwd: string, env: NodeJS.ProcessEnv, logFile: string) {
  const out = openSync(logFile, 'a');
  const child = spawn(process.execPath, [script, ...args], { cwd, env: { ...process.env, ...env }, stdio: ['ignore', out, out] });
  child.unref();
  return child;
}

/** Servers left by a run that was killed half-way (their log files would also block the cleanup on Windows). */
function stopLeftovers() {
  const file = join(RUN, 'pids.json');
  if (!existsSync(file)) return;
  for (const pid of JSON.parse(readFileSync(file, 'utf8')) as number[]) {
    try {
      process.kill(pid);
    } catch {
      /* already gone */
    }
  }
}

async function portFree(url: string, what: string) {
  try {
    await fetch(url, { signal: AbortSignal.timeout(1500) });
  } catch {
    return;
  }
  throw new Error(`something already answers at ${url}; stop it or pick another port (${what})`);
}

export default async function globalSetup() {
  stopLeftovers();
  await new Promise((r) => setTimeout(r, 500));
  await portFree(`${API}/health`, 'E2E_API_PORT');
  await portFree(BASE, 'E2E_WEB_PORT');
  rmSync(RUN, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  mkdirSync(join(RUN, 'uploads'), { recursive: true });
  mkdirSync(join(RUN, 'private'), { recursive: true });
  // the site's data cache outlives builds and the database is made fresh below: drop it before building, or the build
  // and the pages it serves show rows from an earlier run's database
  rmSync(join(FRONTEND, '.next-e2e', 'cache', 'fetch-cache'), { recursive: true, force: true });

  if (!skip.includes('api')) {
    log('building the API (E2E_SKIP_BUILD=api to skip)');
    run(bin('@nestjs/cli/bin/nest.js', BACKEND), ['build'], BACKEND, {}, true);
  }
  if (!skip.includes('web')) {
    log('building the site into frontend/.next-e2e (E2E_SKIP_BUILD=web to skip)');
    const envFile = join(FRONTEND, 'next-env.d.ts');
    const keep = existsSync(envFile) ? readFileSync(envFile, 'utf8') : null;
    try {
      run(bin('next/dist/bin/next', FRONTEND), ['build'], FRONTEND, webEnv(), true);
    } finally {
      if (keep !== null) writeFileSync(envFile, keep); // next build points it at .next-e2e; your dev setup keeps its own
    }
  }

  log('fresh database: migrations, seed, test content');
  await freshDatabase();
  prismaScript('seed');
  fixtureScript('demo');

  log('starting the API and the site');
  const api = start('api', join(BACKEND, 'dist', 'main.js'), [], BACKEND, { ...apiEnv(), HOST: '127.0.0.1' }, API_LOG);
  const web = start('web', bin('next/dist/bin/next', FRONTEND), ['start', '-p', String(webEnv().PORT)], FRONTEND, webEnv(), join(RUN, 'web.log'));
  writeFileSync(join(RUN, 'pids.json'), JSON.stringify([api.pid, web.pid]));
  await waitFor(`${API}/health`, 'api', api);
  await waitFor(BASE + '/robots.txt', 'web', web);

  log('test people and content');
  await preparePeople(); // also gives 09351112255 the instructor role through the API (fresh permission cache)
  fixtureScript('demo-instructor', ['09351112255']); // links that user to the demo course's speaker
  await exec(readFileSync(join(E2E, 'fixtures', 'sql', 'base.sql'), 'utf8'));
  await prepareContent();
  await closeDb();
  log('ready');
}
