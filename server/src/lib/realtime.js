import { Server } from 'socket.io';
import { SOCKET_EVENTS } from '@tillbook/shared/constants';
import { env } from '#src/config/env.js';
import { ACCESS_COOKIE } from '#src/lib/cookies.js';
import { logger } from '#src/lib/logger.js';
import { verifyRealtimeTicket } from '#src/lib/tokens.js';
import { authenticate } from '#src/middleware/auth.js';
import { Product } from '#src/models/Product.js';

/**
 * Live updates over Socket.IO. Connections are authenticated by the same session as the API
 * (its cookie, or a one-minute ticket the cookie paid for). Events carry only what every role may see (ids, invoice numbers,
 * totals, stock levels), never cost or profit; screens refetch what they need.
 */
let io = null;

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
}

/**
 * Tell every till the new stock levels of these products. Called after the transaction
 * commits, so clients never see a level that was rolled back.
 */
export async function broadcastStock(productIds) {
  if (!io || productIds.length === 0) return;
  const products = await Product.find({ _id: { $in: productIds } })
    .select('stock')
    .lean();
  broadcast(SOCKET_EVENTS.STOCK_UPDATED, {
    products: products.map((p) => ({ id: String(p._id), stock: p.stock })),
  });
}

/** Something changed many products at once (an import): clients reload their catalogue. */
export function broadcastCatalogChanged() {
  broadcast(SOCKET_EVENTS.STOCK_UPDATED, { all: true });
}
