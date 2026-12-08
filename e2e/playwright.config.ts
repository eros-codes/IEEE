import { defineConfig, devices } from '@playwright/test';
import { BASE } from './support/env';

/**
 * Browser scenarios for the whole site. `npm run test:ui` from the repository root:
 * builds the API and the site, makes a fresh database (ieee_e2e), starts both on their own ports (3100 / 3101)
 * and runs the specs in order (they share one database, so one worker).
 */
export default defineConfig({
  testDir: './specs',
  globalSetup: './support/global-setup.ts',
  globalTeardown: './support/global-teardown.ts',
  workers: 1,
  fullyParallel: false,
  timeout: 180_000,
  expect: { timeout: 8_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  outputDir: 'test-results',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: BASE,
    locale: 'fa-IR',
    timezoneId: 'Asia/Tehran',
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
