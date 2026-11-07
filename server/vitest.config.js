import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.js', 'tests/**/*.test.js'],
    globalSetup: ['tests/setup/global.js'],
    env: {
      NODE_ENV: 'test',
      DEMO_MODE: 'true',
      DEMO_RESET_KEY: 'a-very-long-secret-reset-key-for-tests',
    },
    testTimeout: 20_000,
    hookTimeout: 120_000,
  },
});
