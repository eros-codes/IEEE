import './common/bigint';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { BlockList, isIP } from 'node:net';
import { resolve } from 'node:path';
import { AppConfig } from './config/app-config';
import { requestContext } from './common/request-context';
import { isAdminPath, routePath } from './common/utils/path';
import { contextOf, SecurityService } from './security/security.service';

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** "1.2.3.4, 10.0.0.0/8, ::1" → BlockList (empty input → null = no restriction). */
export function ipList(spec: string): BlockList | null {
  const parts = spec
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return null;
  const list = new BlockList();
  for (const p of parts) {
    const [addr, bits] = p.split('/');
    const fam = isIP(addr);
    if (!fam) throw new Error(`ADMIN_ALLOWED_IPS: "${p}" is not an IP or CIDR`);
    const type = fam === 6 ? 'ipv6' : 'ipv4';
    if (bits) list.addSubnet(addr, Number(bits), type);
    else list.addAddress(addr, type);
  }
  return list;
}

const ipAllowed = (list: BlockList, ip: string | undefined) => {
  if (!ip) return false;
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  const fam = isIP(v4);
  return fam ? list.check(v4, fam === 6 ? 'ipv6' : 'ipv4') : false;
};

/** 'loopback' | '2' | '10.0.0.1, 10.0.0.2' → value for express's "trust proxy". */
function trustProxy(v: string): string | number | boolean {
  if (/^\d+$/.test(v)) return Number(v);
  if (v === 'true' || v === 'false') return v === 'true';
  return v;
}

/** The OpenAPI document's header (Swagger UI in development, and scripts/export-openapi.ts). */
export function openApiConfig() {
  return new DocumentBuilder()
    .setTitle('IEEE Tabriz SB API')
    .setVersion('1.0')
    .addBearerAuth()
    .addCookieAuth('access_token')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'X-CSRF-Token' }, 'csrf')
    .addSecurityRequirements('csrf')
    .build();
}

/** Shared by main.ts and the e2e tests so both run the exact same app. */
export function configureApp(app: INestApplication) {
  const cfg = app.get(AppConfig);
  const security = app.get(SecurityService);
  const express = app as NestExpressApplication;
  const forceHttps = cfg.get('FORCE_HTTPS') === undefined ? cfg.isProd : ['true', '1'].includes(cfg.get('FORCE_HTTPS')!);
  const origins = cfg
    .get('CORS_ORIGINS')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
  const self = new URL(cfg.get('API_PUBLIC_URL')).origin;
  const adminIps = ipList(cfg.get('ADMIN_ALLOWED_IPS'));

  // only believe X-Forwarded-For / -Proto from our own reverse proxy; otherwise clients could fake their IP
  express.set('trust proxy', trustProxy(cfg.get('TRUST_PROXY')));
  express.disable('x-powered-by');
  app.setGlobalPrefix('api');

  // 0) a request id for every request (in the logs and the X-Request-Id header), and one access-log line per request:
  // method, path without the query string (it can hold phone numbers or codes), status, duration. Health checks are
  // left out (the orchestrator polls them every few seconds).
  express.use(requestContext);
  if (cfg.get('ACCESS_LOG')) {
    const http = new Logger('HTTP');
    express.use((req: Request, res: Response, next: NextFunction) => {
      const started = process.hrtime.bigint();
      res.on('finish', () => {
        const path = routePath(req);
        if (path.startsWith('/api/health')) return;
        const ms = Number((process.hrtime.bigint() - started) / 1_000_000n);
        const line = `${req.method} ${path} ${res.statusCode} ${ms}ms`;
        if (res.statusCode >= 500) http.error(line);
        else if (res.statusCode >= 400) http.warn(line);
        else http.log(line);
      });
      next();
    });
  }

  // 1) HTTPS only (behind nginx this reads X-Forwarded-Proto)
  if (forceHttps) {
    express.use(async (req: Request, res: Response, next: NextFunction) => {
      if (req.secure) return next();
      if (req.method === 'GET' || req.method === 'HEAD') return res.redirect(308, `https://${req.hostname}${req.originalUrl}`);
      await security.record('http_blocked', contextOf(req));
      res.status(403).json({ statusCode: 403, code: 'https_required', message: 'فقط از طریق HTTPS' });
    });
  }

  // 2) security headers. The API only answers JSON, so its CSP allows nothing.
  express.use(
    helmet({
      contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
      crossOriginOpenerPolicy: { policy: 'same-origin' },
      referrerPolicy: { policy: 'no-referrer' },
      hsts: forceHttps ? { maxAge: 63_072_000, includeSubDomains: true, preload: false } : false,
      frameguard: { action: 'deny' },
      xPoweredBy: false,
    }),
  );
  express.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
    // personal data must not sit in shared caches or the browser's back/forward cache
    if (/^\/api\/(auth|me|admin)\b/.test(routePath(req))) res.setHeader('Cache-Control', 'no-store');
    next();
  });
  if (!cfg.isProd) {
    // Swagger UI needs scripts and styles (docs are off in production)
    express.use('/api/docs', (_req: Request, res: Response, next: NextFunction) => {
      res.removeHeader('Content-Security-Policy');
      next();
    });
  }

  // 3) foreign origins can't send state-changing requests at all (logged-in ones also need the CSRF token)
  express.use(async (req: Request, res: Response, next: NextFunction) => {
    if (!UNSAFE.has(req.method)) return next();
    const origin = req.headers.origin;
    // no Origin = not a cross-site browser request (curl, server-to-server, the gateway); 'null' = sandboxed/file page → blocked
    if (!origin || origins.includes(origin) || origin === self) return next();
    await security.record('origin_blocked', contextOf(req), { details: { origin: String(origin).slice(0, 200) } });
    res.status(403).json({ statusCode: 403, code: 'origin_blocked', message: 'درخواست از مبدأ ناشناس پذیرفته نمی‌شود' });
  });

  // 4) optional: admin routes only from the branch's network / VPN
  if (adminIps) {
    // matched on the normalized path: the router also serves /api/ADMIN/… and /api//admin/… to admin handlers
    express.use(async (req: Request, res: Response, next: NextFunction) => {
      if (!isAdminPath(req) || ipAllowed(adminIps, req.ip)) return next();
      await security.record('admin_ip_blocked', contextOf(req));
      res.status(403).json({ statusCode: 403, code: 'admin_ip_blocked', message: 'دسترسی به بخش مدیریت از این شبکه مجاز نیست' });
    });
  }

  // 5) body size: files use multipart (own limits per kind); JSON / forms are small
  express.useBodyParser('json', { limit: cfg.get('BODY_LIMIT') });
  express.useBodyParser('urlencoded', { limit: cfg.get('BODY_LIMIT'), extended: false, parameterLimit: 200 });
  app.use(cookieParser());

  // 6) CORS: exact origins only, never "*" with credentials
  app.enableCors({
    origin: (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => cb(null, !origin || origins.includes(origin)),
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'Range'],
    exposedHeaders: ['Content-Range', 'Content-Disposition', 'Retry-After'],
    maxAge: 600,
  });

  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: false }, stopAtFirstError: false }),
  );

  if (cfg.get('STORAGE_DRIVER') === 'local') {
    // form files and submissions hold personal data: never served statically. Old links go to the gated route.
    const site = cfg.get('APP_URL').replace(/\/$/, '');
    express.use((req: Request, res: Response, next: NextFunction) => {
      const m = /^\/files\/((?:forms|submissions)\/.*)$/.exec(routePath(req));
      if (!m) return next();
      if (!/^(forms|submissions)\/\d{4}\/\d{2}\/[a-z0-9_-]{16}\.(pdf|jpg|png)$/.test(m[1]))
        return res.status(404).json({ statusCode: 404, code: 'not_found', message: 'پیدا نشد' });
      // the original case of the random name matters: take it from the raw path
      res.redirect(302, `${site}/api/files/${(req.originalUrl ?? req.url).split('?')[0].replace(/^.*?\/files\//i, '')}`);
    });
    express.useStaticAssets(resolve(cfg.get('LOCAL_STORAGE_DIR')), {
      prefix: '/files',
      index: false,
      dotfiles: 'deny',
      redirect: false,
      setHeaders: (res) => {
        // uploaded files: images / PDFs / audio only (type sniffed at upload); nothing in them may run
        res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'");
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'); // the site and admin panel show them
      },
    });
  }
  if (!cfg.isProd) {
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, openApiConfig()));
  }
}
