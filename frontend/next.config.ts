import type { NextConfig } from 'next';

/**
 * Where this server reaches the NestJS API (server components, and the /api proxy in development).
 * In production nginx sends /api and /files straight to the API; the rewrites below are a fallback.
 */
const API = (process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3000/api').replace(/\/$/, '');
const API_ORIGIN = new URL(API).origin;

const security = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), usb=(), interest-cohort=()' },
];

const config: NextConfig = {
  // the UI tests (e2e/) build into their own folder so they never replace your build
  distDir: process.env.NEXT_DIST_DIR || '.next',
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
    return [{ source: '/:path*', headers: security }];
  },
};

export default config;
