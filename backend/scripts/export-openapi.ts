/**
 * Writes the API contract (OpenAPI 3) to openapi.json, from the controllers and DTOs themselves — no server, no
 * database: Nest's preview mode builds the module graph without creating any service.
 *
 *   npm run api:contract -w backend          # write openapi.json (then: npm run api:types -w frontend)
 *   npm run api:contract:check -w backend    # CI: fail if openapi.json is not what the code describes
 *
 * openapi.json is committed: a change to it in a pull request is a change to the API that the reviewer can see.
 */
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// configuration is validated when AppModule loads; nothing connects in preview mode, so throwaway values (random,
// never written anywhere) are enough
const rnd = (n: number) => randomBytes(n).toString('base64');
const placeholders: Record<string, string> = {
  NODE_ENV: 'development',
  APP_URL: 'http://localhost:3001',
  DATABASE_URL: 'postgresql://contract@localhost:5432/contract',
  JWT_ACCESS_SECRET: rnd(48),
  JWT_SIGNUP_SECRET: rnd(48),
  OTP_SECRET: rnd(48),
  PII_KEY: rnd(32),
  REDIS_URL: '',
};
for (const [k, v] of Object.entries(placeholders)) process.env[k] = v;

/** Keys sorted at every level, so the file only changes when the API does. */
function sorted(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sorted);
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, sorted((v as Record<string, unknown>)[k])]),
    );
  return v;
}

async function main() {
  const { AppModule } = await import('../src/app.module');
  const { openApiConfig } = await import('../src/setup');
  const app = await NestFactory.create(AppModule, { preview: true, logger: false, abortOnError: false });
  app.setGlobalPrefix('api');
  const doc = SwaggerModule.createDocument(app, openApiConfig());
  const text = JSON.stringify(sorted(doc), null, 2) + '\n';
  const file = resolve(__dirname, '../openapi.json');
  if (process.argv.includes('--check')) {
    let old = '';
    try {
      old = readFileSync(file, 'utf8');
    } catch {
      /* missing */
    }
    if (old !== text) {
      console.error('openapi.json is out of date: the API changed. Run `npm run api:contract -w backend` and `npm run api:types -w frontend`, review and commit.');
      process.exit(2);
    }
    console.log('openapi.json matches the code.');
  } else {
    writeFileSync(file, text);
    console.log(`wrote ${file} (${Object.keys(doc.paths).length} paths)`);
  }
  await app.close();
}
main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
