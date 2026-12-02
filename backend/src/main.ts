import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { AppConfig } from './config/app-config';
import { configureApp } from './setup';

async function bootstrap() {
  const prod = process.env.NODE_ENV === 'production';
  // production: no debug/verbose output (no SQL, no request bodies, no codes); errors keep their stack in the server log only
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: prod ? ['fatal', 'error', 'warn', 'log'] : ['fatal', 'error', 'warn', 'log', 'debug', 'verbose'] });
  configureApp(app);
  app.enableShutdownHooks();
  const port = app.get(AppConfig).get('PORT');
  // behind nginx: listen on localhost only so the API can't be reached around the proxy (set HOST=0.0.0.0 in Docker)
  await app.listen(port, process.env.HOST ?? (prod ? '127.0.0.1' : '0.0.0.0'));
}
bootstrap();
