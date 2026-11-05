import { Router } from 'express';
import mongoose from 'mongoose';

export const healthRouter = Router();

// Used by the client to show "Connecting to server…" while a free-tier host wakes up.
healthRouter.get('/', (_req, res) => {
  const db = mongoose.connection.readyState === 1 ? 'up' : 'down';
  res.set('Cache-Control', 'no-store').json({
    status: 'ok',
    db,
    uptime: Math.round(process.uptime()),
  });
});
