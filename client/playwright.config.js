import { defineConfig, devices } from '@playwright/test';

const CLIENT_PORT = 4173;
const API_PORT = 4100;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${CLIENT_PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // API on an in-memory MongoDB with demo accounts.
      command: 'npm run e2e:server',
      cwd: '../server',
      url: `http://localhost:${API_PORT}/api/v1/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      // E2E_RUNTIME=vercel runs the API as the Vercel Function (polling instead of Socket.IO).
      env: { E2E_API_PORT: String(API_PORT), E2E_RUNTIME: process.env.E2E_RUNTIME ?? '' },
    },
    {
      // Production build served by Vite preview, proxying /api to the API above.
      command: `npm run preview -- --port ${CLIENT_PORT} --strictPort`,
      port: CLIENT_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: { API_PROXY_TARGET: `http://localhost:${API_PORT}` },
    },
  ],
});
