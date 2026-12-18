import type { NextConfig } from 'next';
import { resolve } from 'node:path';

/**
 * Where this server reaches the NestJS API (server components, and the /api proxy in development).
 * In production nginx sends /api and /files straight to the API; the rewrites below are a fallback.
 */
const API = (process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3000/api').replace(/\/$/, '');
const API_ORIGIN = new URL(API).origin;

const prod = process.env.NODE_ENV === 'production';

const security = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  // camera: the ticket scanner in the admin panel reads QR codes with it (same origin only)
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), usb=(), interest-cohort=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  // Baseline CSP that holds even without nginx: no plugins, no <base> hijack, no framing, forms only to us and the
  // bank. The full policy (script/img/media sources) is set by nginx (SETUP.md); browsers enforce both.
  {
    key: 'Content-Security-Policy',
    value: "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self' https://www.zarinpal.com https://payment.zarinpal.com https://sandbox.zarinpal.com",
  },
  // HTTPS only (production; development runs on http://localhost)
  ...(prod ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }] : []),
];

const config: NextConfig = {
  // the UI tests (e2e/) build into their own folder so they never replace your build
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // the Docker image (frontend/Dockerfile) runs the self-contained server; dependencies are hoisted to the repo root,
  // so files are traced from there. `next start` (SETUP.md, systemd) builds without it.
  ...(process.env.NEXT_OUTPUT === 'standalone' ? { output: 'standalone' as const, outputFileTracingRoot: resolve(process.cwd(), '..') } : {}),
  poweredByHeader: false,
  reactStrictMode: true,
  async rewrites() {
    // array form = "afterFiles": app routes such as /api/revalidate win over the proxy
    return [
      { source: '/api/:path*', destination: `${API}/:path*` },
      { source: '/files/:path*', destination: `${API_ORIGIN}/files/:path*` },
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: security },
      // the self-hosted fonts: a new version goes in a new folder (src/app/fonts.css), so a year in the browser is safe
      { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ];
  },
};

export default config;
