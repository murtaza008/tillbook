import { useEffect, useSyncExternalStore } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_EVENTS } from '@tillbook/shared/constants';
import { api } from './api';
import { queryClient } from './queryClient';

/**
 * Live updates from the server (Socket.IO, authenticated by the API session). Events carry ids and
 * totals only; screens refresh what they show. The connection state and the last sale are
 * kept in a tiny store so the dashboard can show "Live" and highlight new sales.
 */

// Websockets can't go through a static host's /api rewrite, so in production the socket
// talks to the API host directly (VITE_SOCKET_URL). Same origin when unset (dev proxy).
const SOCKET_ORIGIN = (import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '')
  .trim()
  .replace(/\/$/, '');

/** The handshake carries a one-minute ticket, fetched with the session cookie. */
function fetchTicket(callback) {
  api.post('/realtime/ticket').then(
    ({ ticket }) => callback({ ticket }),
    () => callback({}),
  );
}

let state = { status: 'offline', lastSale: null };
const listeners = new Set();
const setState = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};

export function useRealtimeState() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
    () => state,
  );
}

const refresh = (...keys) => {
  for (const queryKey of keys) queryClient.invalidateQueries({ queryKey });
};

/** New stock levels go straight into the till's catalogue; other lists refetch. */
function applyStock(payload) {
  if (payload?.all) {
    refresh(['pos', 'catalog'], ['products'], ['stock'], ['dashboard']);
    return;
  }
  const levels = new Map((payload?.products ?? []).map((p) => [p.id, p.stock]));
  queryClient.setQueryData(['pos', 'catalog'], (old) =>
    old
      ? {
          ...old,
          products: old.products.map((p) =>
            levels.has(p.id) ? { ...p, stock: levels.get(p.id) } : p,
          ),
        }
      : old,
  );
  refresh(['products'], ['stock']);
}

function createSocket() {
  const socket = io(SOCKET_ORIGIN || undefined, {
    auth: fetchTicket,
    autoConnect: false,
    reconnectionDelay: 2000,
    reconnectionDelayMax: 30_000,
  });

  socket.on('connect', () => setState({ status: 'live' }));
  socket.on('disconnect', () => setState({ status: 'connecting' }));
  socket.io.on('reconnect_attempt', () => setState({ status: 'connecting' }));

  // The access token lasts 15 minutes. When the server refuses the handshake, refresh the
  // session the normal way (any API call does it) and try again.
  socket.on('connect_error', async (error) => {
    setState({ status: 'connecting' });
    if (error.message !== 'UNAUTHENTICATED') return;
    try {
      await api.get('/auth/me');
      setTimeout(() => socket.connect(), 500);
    } catch {
      setState({ status: 'offline' });
    }
  });

  socket.on(SOCKET_EVENTS.SALE_CREATED, (sale) => {
    setState({ lastSale: sale });
    refresh(['dashboard'], ['sales'], ['customers'], ['reports']);
  });
  socket.on(SOCKET_EVENTS.RETURN_CREATED, () => {
    refresh(['dashboard'], ['sales'], ['returns'], ['customers'], ['reports']);
  });
  socket.on(SOCKET_EVENTS.STOCK_UPDATED, applyStock);
  socket.on(SOCKET_EVENTS.SETTINGS_UPDATED, () => refresh(['settings']));
  return socket;
}

/** Connect while a user is signed in; disconnect when they sign out. */
export function useRealtime(userId) {
  useEffect(() => {
    if (!userId) return undefined;
    const socket = createSocket();
    setState({ status: 'connecting' });
    socket.connect();
    return () => {
      socket.removeAllListeners();
      socket.io.removeAllListeners();
      socket.disconnect();
      setState({ status: 'offline' });
    };
  }, [userId]);
}
