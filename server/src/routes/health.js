import { Router } from 'express';
import mongoose from 'mongoose';
import { realtimeMode } from '#src/lib/realtime.js';

export const healthRouter = Router();

// Used by the client to show "Connecting to server…" while a free-tier host wakes up.
healthRouter.get('/', (_req, res) => {
  const db = mongoose.connection.readyState === 1 ? 'up' : 'down';
  res.set('Cache-Control', 'no-store').json({
    status: 'ok',
    db,
    uptime: Math.round(process.uptime()),
    // How the client should listen for live updates: 'socket' or 'poll'.
    realtime: realtimeMode(),
  });
});
