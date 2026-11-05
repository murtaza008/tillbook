/**
 * API for Playwright: a throwaway in-memory replica set, demo mode on, fixed port.
 * Never touches Atlas.
 */
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: 'wiredTiger' },
});

Object.assign(process.env, {
  NODE_ENV: 'development',
  LOG_LEVEL: 'warn',
  PORT: process.env.E2E_API_PORT ?? '4100',
  MONGODB_URI: replSet.getUri(),
  MONGODB_DB: 'tillbook_e2e',
  CLIENT_ORIGIN: 'http://localhost:4173',
  JWT_ACCESS_SECRET: 'e2e-access-secret-that-is-long-enough-1234567',
  JWT_REFRESH_SECRET: 'e2e-refresh-secret-that-is-long-enough-1234567',
  BCRYPT_ROUNDS: '4',
  AUTH_RATE_LIMIT: '1000',
  DEMO_MODE: 'true',
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => replSet.stop());
}

// env.js reads process.env on import, so load the app only now.
await import('../src/index.js');
