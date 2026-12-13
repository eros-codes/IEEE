import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Unit tests for the site's pure logic (dates, labels, which event goes where, what the English page shows), next to
 * the code as *.test.ts(x). Pages and components are covered by the browser tests in e2e/.
 */
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // modules marked server-only refuse to load outside React Server Components; the pure helpers in them are fine here
      'server-only': fileURLToPath(new URL('./test/server-only.ts', import.meta.url)),
    },
  },
  esbuild: { jsx: 'automatic' },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
    // dates are formatted in Tehran time; the machine's own zone must not matter
    env: { TZ: 'UTC' },
  },
});
