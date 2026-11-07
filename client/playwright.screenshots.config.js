import { defineConfig, devices } from '@playwright/test';

/**
 * Takes the landing page screenshots from the real app with the demo shop loaded:
 *   npm run screenshots -w client
 * Writes WebP files to public/screenshots. Not part of the e2e suite.
 */
const CLIENT_PORT = 4174;
const API_PORT = 4101;

export default defineConfig({
  testDir: './scripts/screenshots',
  workers: 1,
  timeout: 240_000,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${CLIENT_PORT}`,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  },
  webServer: [
    {
      command: 'npm run e2e:server',
      cwd: '../server',
      url: `http://localhost:${API_PORT}/api/v1/health`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: { E2E_API_PORT: String(API_PORT), E2E_SEED: '1' },
    },
    {
      command: `npm run preview -- --port ${CLIENT_PORT} --strictPort`,
      port: CLIENT_PORT,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { API_PROXY_TARGET: `http://localhost:${API_PORT}` },
    },
  ],
});
