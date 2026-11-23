import { useEffect, useSyncExternalStore } from 'react';
import { SOCKET_EVENTS } from '@tillbook/shared/constants';
import { api } from './api';
import { queryClient } from './queryClient';

/**
 * Live updates from the server. Events carry ids and totals only; screens refresh what they
 * show. The connection state and the last sale are kept in a tiny store so the dashboard
 * can show "Live" and highlight new sales.
 *
 * Two transports, chosen by the server's /health answer:
 * - 'socket': Socket.IO, when the API is a long-running server (local dev, a Node host).
 * - 'poll': a short poll of GET /realtime/events, when the API runs as serverless functions
 *   (Vercel), which can't hold a websocket open.
 */

// Only for an API on another host than the page: where the socket connects. Same origin
// when unset (the dev proxy, or a host that serves both).
const SOCKET_ORIGIN = (import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '')
  .trim()
  .replace(/\/$/, '');
const POLL_MS = 4000;
// Ask again from a little before the last answer, so an event written a moment late by
// another function instance isn't missed. Ids already seen are skipped.
const POLL_OVERLAP_MS = 5000;

// transport: how events arrive ('socket' | 'poll'). feed: the latest sales and returns seen
// since the app opened, newest first, for the live activity list in the top bar.
let state = { status: 'offline', lastSale: null, transport: null, feed: [] };
const FEED_SIZE = 20;
const pushFeed = (entry) => ({ feed: [entry, ...state.feed].slice(0, FEED_SIZE) });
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

/**
 * Whatever happened while not listening (connecting, a dropped network, a sleeping tab) was
 * missed, so on every (re)connect the screens that show live data reload once.
 */
const catchUp = () =>
  refresh(['pos', 'catalog'], ['stock'], ['products'], ['dashboard'], ['sales'], ['returns']);

const HANDLERS = {
  [SOCKET_EVENTS.SALE_CREATED]: (sale) => {
    setState({
      lastSale: sale,
      ...pushFeed({ kind: 'sale', key: `sale-${sale.id}`, at: sale.createdAt, ...sale }),
    });
    refresh(['dashboard'], ['sales'], ['customers'], ['reports']);
  },
  [SOCKET_EVENTS.RETURN_CREATED]: (ret) => {
    setState(pushFeed({ kind: 'return', key: `return-${ret.id}`, at: ret.createdAt, ...ret }));
    refresh(['dashboard'], ['sales'], ['returns'], ['customers'], ['reports']);
  },
  [SOCKET_EVENTS.STOCK_UPDATED]: applyStock,
  [SOCKET_EVENTS.SETTINGS_UPDATED]: () => refresh(['settings']),
};

/** The handshake carries a one-minute ticket, fetched with the session cookie. */
function fetchTicket(callback) {
  api.post('/realtime/ticket').then(
    ({ ticket }) => callback({ ticket }),
    () => callback({}),
  );
}

/** Socket.IO transport. The library is loaded only when this mode is used. */
async function startSocket() {
  const { io } = await import('socket.io-client');
  const socket = io(SOCKET_ORIGIN || undefined, {
    auth: fetchTicket,
    autoConnect: false,
    reconnectionDelay: 2000,
    reconnectionDelayMax: 30_000,
  });

  socket.on('connect', () => {
    setState({ status: 'live' });
    catchUp();
  });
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

  for (const [event, handle] of Object.entries(HANDLERS)) socket.on(event, handle);
  socket.connect();

  return () => {
    socket.removeAllListeners();
    socket.io.removeAllListeners();
    socket.disconnect();
  };
}

/** Polling transport: every few seconds while the tab is visible, at once when it returns. */
function startPolling() {
  let since = null;
  let timer = null;
  let busy = false;
  let stopped = false;
  const seen = new Set();

  async function tick() {
    clearTimeout(timer);
    if (stopped || busy) return;
    if (document.visibilityState === 'hidden') {
      timer = setTimeout(tick, POLL_MS);
      return;
    }
    busy = true;
    try {
      const { now, events } = await api.get('/realtime/events', { query: { since } });
      if (stopped) return;
      for (const { id, type, payload } of events) {
        if (seen.has(id)) continue;
        seen.add(id);
        HANDLERS[type]?.(payload);
      }
      // Ids only matter for the overlap window; keep the set small.
      if (seen.size > 500) [...seen].slice(0, seen.size - 200).forEach((id) => seen.delete(id));
      if (since === null || state.status !== 'live') catchUp();
      since = new Date(Date.parse(now) - POLL_OVERLAP_MS).toISOString();
      setState({ status: 'live' });
    } catch {
      if (!stopped) setState({ status: 'connecting' });
    } finally {
      busy = false;
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    }
  }

  const onVisible = () => {
    if (document.visibilityState === 'visible') tick();
  };
  document.addEventListener('visibilitychange', onVisible);
  tick();

  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

const healthQuery = {
  queryKey: ['health'],
  queryFn: ({ signal }) => api.get('/health', { signal }),
  staleTime: 60_000,
  retry: 3,
};

/** Listen while a user is signed in; stop when they sign out. */
export function useRealtime(userId) {
  useEffect(() => {
    if (!userId) return undefined;
    let stop = null;
    let cancelled = false;
    setState({ status: 'connecting' });

    queryClient
      .fetchQuery(healthQuery)
      .then((health) => {
        const transport = health?.realtime === 'poll' ? 'poll' : 'socket';
        setState({ transport });
        return transport === 'poll' ? startPolling() : startSocket();
      })
      .then((stopTransport) => {
        if (cancelled) stopTransport();
        else stop = stopTransport;
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'offline' });
      });

    return () => {
      cancelled = true;
      stop?.();
      setState({ status: 'offline', lastSale: null, feed: [] });
    };
  }, [userId]);
}
