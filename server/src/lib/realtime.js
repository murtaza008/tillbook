import { Server } from 'socket.io';
import { SOCKET_EVENTS } from '@tillbook/shared/constants';
import { env } from '#src/config/env.js';
import { ACCESS_COOKIE } from '#src/lib/cookies.js';
import { logger } from '#src/lib/logger.js';
import { verifyRealtimeTicket } from '#src/lib/tokens.js';
import { authenticate } from '#src/middleware/auth.js';
import { LiveEvent } from '#src/models/LiveEvent.js';
import { Product } from '#src/models/Product.js';

/**
 * Live updates. Two transports carry the same events:
 * - Socket.IO, when the API runs as a long-lived server (local, Render). Connections are
 *   authenticated by the API session: its cookie, or a one-minute ticket the cookie paid for.
 * - An event log that clients poll (GET /realtime/events), when the API runs as serverless
 *   functions that can't hold a websocket (Vercel). Turned on by the function entry point.
 * Events carry only what every role may see (ids, invoice numbers, totals, stock levels),
 * never cost or profit; screens refetch what they need.
 */
let io = null;
let eventLog = false;
// Work that finishes after the response is sent. A serverless platform may freeze the
// function once it has answered, so it is told to wait (Vercel's waitUntil).
let keepAlive = () => {};

export function enableEventLog({ waitUntil } = {}) {
  eventLog = true;
  if (waitUntil) keepAlive = waitUntil;
}

export function disableEventLog() {
  eventLog = false;
  keepAlive = () => {};
}

/** How clients should listen: 'socket', 'poll' or 'off' (scripts, tests). */
export const realtimeMode = () => (io ? 'socket' : eventLog ? 'poll' : 'off');

function readCookie(header, name) {
  for (const part of (header ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return null;
}

export function attachRealtime(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: env.CLIENT_ORIGIN, credentials: true },
    serveClient: false,
  });

  // A ticket from POST /realtime/ticket (client and API on different hosts), or the access
  // cookie itself when the socket shares the API's origin.
  io.use(async (socket, next) => {
    const ticket = socket.handshake.auth?.ticket;
    const user =
      typeof ticket === 'string'
        ? await authenticate(ticket, verifyRealtimeTicket)
        : await authenticate(readCookie(socket.handshake.headers.cookie, ACCESS_COOKIE));
    if (!user) return next(new Error('UNAUTHENTICATED'));
    socket.data.user = user;
    return next();
  });

  io.on('connection', (socket) => {
    socket.join(`role:${socket.data.user.role}`);
    logger.debug({ user: socket.data.user.id }, 'Realtime client connected');
  });
  return io;
}

export function closeRealtime() {
  io?.close();
  io = null;
}

/** Send an event to everyone signed in. A no-op when realtime isn't running (tests, scripts). */
export function broadcast(event, payload) {
  io?.emit(event, payload);
  if (eventLog) {
    keepAlive(
      LiveEvent.create({ type: event, payload }).catch((err) =>
        logger.warn({ err, event }, 'Could not record live event'),
      ),
    );
  }
}

/**
 * Tell every till the new stock levels of these products. Called after the transaction
 * commits, so clients never see a level that was rolled back.
 */
export function broadcastStock(productIds) {
  if (realtimeMode() === 'off' || productIds.length === 0) return Promise.resolve();
  const work = Product.find({ _id: { $in: productIds } })
    .select('stock')
    .lean()
    .then((products) =>
      broadcast(SOCKET_EVENTS.STOCK_UPDATED, {
        products: products.map((p) => ({ id: String(p._id), stock: p.stock })),
      }),
    );
  keepAlive(work.catch(() => {}));
  return work;
}

/** Something changed many products at once (an import): clients reload their catalogue. */
export function broadcastCatalogChanged() {
  broadcast(SOCKET_EVENTS.STOCK_UPDATED, { all: true });
}
