import { Router } from 'express';
import { signRealtimeTicket } from '#src/lib/tokens.js';
import { requireAuth } from '#src/middleware/auth.js';

export const realtimeRouter = Router();

// A short-lived ticket for the Socket.IO handshake (see signRealtimeTicket).
realtimeRouter.post('/ticket', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store').json({ ticket: signRealtimeTicket(req.user) });
});
