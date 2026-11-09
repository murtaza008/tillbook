import { Router } from 'express';
import { z } from 'zod';
import { instant } from '#src/lib/params.js';
import { realtimeMode } from '#src/lib/realtime.js';
import { signRealtimeTicket } from '#src/lib/tokens.js';
import { requireAuth } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import { LiveEvent } from '#src/models/LiveEvent.js';

export const realtimeRouter = Router();

// A short-lived ticket for the Socket.IO handshake (see signRealtimeTicket).
realtimeRouter.post('/ticket', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store').json({ ticket: signRealtimeTicket(req.user) });
});

const eventsQuery = z.object({ since: instant.optional() });
const MAX_AGE_MS = 5 * 60_000;

/**
 * Live events after `since`, for hosts without websockets (see lib/realtime.js). Without
 * `since` it only returns the server's clock, which the client uses as its first cursor.
 * Clients ask again from a few seconds before the last `now` and skip ids they have seen,
 * so an event written a moment late by another function instance is not missed.
 */
realtimeRouter.get('/events', requireAuth, validate({ query: eventsQuery }), async (req, res) => {
  const now = new Date();
  let events = [];
  const { since: after } = req.valid.query;
  if (after && realtimeMode() === 'poll') {
    const since = new Date(Math.max(after.getTime(), now - MAX_AGE_MS));
    events = await LiveEvent.find({ createdAt: { $gt: since } })
      .sort({ createdAt: 1, _id: 1 })
      .limit(200)
      .lean();
  }
  res.set('Cache-Control', 'no-store').json({
    now: now.toISOString(),
    events: events.map((e) => ({ id: String(e._id), type: e.type, payload: e.payload })),
  });
});
