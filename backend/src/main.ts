import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { AppLogger } from './common/app-logger';
import { AppConfig } from './config/app-config';
import { configureApp } from './setup';

async function bootstrap() {
  const prod = process.env.NODE_ENV === 'production';
  // production: no debug/verbose output (no SQL, no request bodies, no codes); errors keep their stack in the server log only.
  // LOG_FORMAT=json|text (default: json in production) — one JSON object per line, with the request id.
  const logger = new AppLogger({
    json: (process.env.LOG_FORMAT ?? (prod ? 'json' : 'text')) === 'json',
    levels: prod ? ['fatal', 'error', 'warn', 'log'] : ['fatal', 'error', 'warn', 'log', 'debug', 'verbose'],
  });
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger });
  configureApp(app);
  app.enableShutdownHooks();
  const port = app.get(AppConfig).get('PORT');
  // behind nginx: listen on localhost only so the API can't be reached around the proxy (set HOST=0.0.0.0 in Docker)
  await app.listen(port, process.env.HOST ?? (prod ? '127.0.0.1' : '0.0.0.0'));
  if (prod && app.get(AppConfig).get('APP_STAGE') === 'staging')
    logger.warn('APP_STAGE=staging: a trial server. Console SMS/mail and test payments are allowed; wipe the database before launch', 'Bootstrap');
}
bootstrap().catch((e: unknown) => {
  console.error('API failed to start:', e);
  process.exit(1);
});
