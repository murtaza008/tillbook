import http from 'node:http';
import { createApp } from '#src/app.js';
import { connectDb, disconnectDb } from '#src/config/db.js';
import { env } from '#src/config/env.js';
import { logger } from '#src/lib/logger.js';
import { attachRealtime, closeRealtime } from '#src/lib/realtime.js';
import { ensureDemoUsers } from '#src/services/auth.service.js';

const app = createApp();
const server = http.createServer(app);
attachRealtime(server);

async function start() {
  await connectDb(env.MONGODB_URI, env.MONGODB_DB);
  if (env.DEMO_MODE) {
    await ensureDemoUsers();
    logger.info('Demo mode on: demo accounts ready');
  }
  server.listen(env.PORT, () => logger.info(`API listening on http://localhost:${env.PORT}`));
}

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down');
  closeRealtime();
  server.close();
  await disconnectDb();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

start().catch((err) => {
  logger.fatal({ err }, 'Failed to start');
  process.exit(1);
});
