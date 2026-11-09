/**
 * Vercel Function: the whole Express API. vercel.json rewrites /api/* here, and Express
 * still sees the original URL, so routing is the same as on a normal server.
 *
 * Differences from server/src/index.js (the long-running server):
 * - No Socket.IO (functions can't hold a websocket). Live events go to an event log that
 *   clients poll instead; /health tells the client which mode to use.
 * - The database connects on the first request of each instance and is then reused.
 */
import { waitUntil } from '@vercel/functions';

// config/env.js reads the environment when it is first imported, so the app loads lazily.
process.env.NODE_ENV ??= 'production';

async function start() {
  const [{ createApp }, { connectDb }, { env }, { enableEventLog }, { ensureDemoUsers }] =
    await Promise.all([
      import('../server/src/app.js'),
      import('../server/src/config/db.js'),
      import('../server/src/config/env.js'),
      import('../server/src/lib/realtime.js'),
      import('../server/src/services/auth.service.js'),
    ]);
  enableEventLog({ waitUntil });
  await connectDb(env.MONGODB_URI, env.MONGODB_DB);
  if (env.DEMO_MODE) await ensureDemoUsers();
  return createApp();
}

let ready = null;

export default async function handler(req, res) {
  ready ??= start().catch((err) => {
    ready = null; // try again on the next request
    throw err;
  });
  let app;
  try {
    app = await ready;
  } catch (err) {
    console.error('Tillbook API failed to start', err);
    // Plain text on purpose: the client treats it like an unreachable server and retries.
    res.statusCode = 503;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end('The server is starting. Try again in a moment.');
    return;
  }
  app(req, res);
}
