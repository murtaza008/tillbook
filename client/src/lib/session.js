import { queryOptions } from '@tanstack/react-query';
import { redirect } from 'react-router';
import { homePathForRole } from '@/app/navigation';
import { api, onSessionEvents } from './api';
import { queryClient } from './queryClient';

export const SESSION_KEY = ['session'];

async function fetchSession() {
  try {
    const { user } = await api.get('/auth/me');
    return user;
  } catch (err) {
    if (err?.status === 401) return null;
    throw err;
  }
}

/** The signed-in user, or null. Kept forever; changed only by sign-in/out events. */
export const sessionQuery = queryOptions({
  queryKey: SESSION_KEY,
  queryFn: fetchSession,
  staleTime: Infinity,
  gcTime: Infinity,
  // Keep trying while the API wakes from a cold start (~1 minute); 4xx are final.
  retry: (count, err) => Boolean(err?.isNetwork) && count < 20,
  retryDelay: (attempt) => Math.min(1500 * 1.4 ** attempt, 5000),
});

export const getSession = () => queryClient.ensureQueryData(sessionQuery);

export function setSession(user) {
  queryClient.setQueryData(SESSION_KEY, user);
}

let endReason = null;

/** Why the last session ended: 'signed_out' (deliberate) or 'expired'. */
export const sessionEndReason = () => endReason;

/** Drop every cached query from the previous user, then store the new session. */
export function startSession(user) {
  endReason = null;
  queryClient.clear();
  setSession(user);
}

export function endSession(reason) {
  endReason = reason;
  // Only a deliberate sign-out wipes the cache. An expiry can fire while the session
  // query itself is loading, and clearing would cancel it under the route loader.
  // The next sign-in clears everything anyway (startSession).
  if (reason === 'signed_out') queryClient.clear();
  setSession(null);
}

onSessionEvents({
  refreshed: (user) => user && setSession(user),
  // AppShell watches the session and sends the user to /login.
  expired: () => endSession('expired'),
});

function loginRedirect(request) {
  const url = new URL(request.url);
  const next = url.pathname + url.search;
  return redirect(next && next !== '/' ? `/login?next=${encodeURIComponent(next)}` : '/login');
}

/** Route loader: signed-in users only. */
export async function requireUser({ request }) {
  const user = await getSession();
  if (!user) throw loginRedirect(request);
  return user;
}

/** Route loader: admins only; staff are sent to their home page. */
export async function requireAdmin(args) {
  const user = await requireUser(args);
  if (user.role !== 'admin') throw redirect(homePathForRole(user.role));
  return null;
}

/** Only allow same-app relative paths as ?next= targets (no open redirects). */
export function safeNext(value) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null;
  return value;
}
