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
if (process.env.E2E_RUNTIME === 'vercel') {
  // The Vercel Function entry (api/index.js) behind a plain HTTP server: no Socket.IO, the
  // database connects on the first request, and live updates go through the event log.
  const http = await import('node:http');
  const { default: handler } = await import('../../api/index.js');
  const port = Number(process.env.PORT);
  await new Promise((resolve) => http.createServer(handler).listen(port, resolve));
  await fetch(`http://localhost:${port}/api/v1/health`); // connect now, like a warm instance
  console.log(`Vercel-style API listening on http://localhost:${port}`);
} else {
  await import('../src/index.js');
}

// E2E_SEED=1 starts with the demo shop loaded (used to take the landing page screenshots).
if (process.env.E2E_SEED === '1') {
  const { default: mongoose } = await import('mongoose');
  const { resetDemo } = await import('../src/services/demo.service.js');
  if (mongoose.connection.readyState !== 1) await mongoose.connection.asPromise();
  for (const name of mongoose.modelNames()) await mongoose.model(name).createIndexes();
  const result = await resetDemo();
  console.log(`Demo data loaded: ${result.sales} sales`);
}
