import { useQuery } from '@tanstack/react-query';
import { sessionQuery } from '@/lib/session';

/** The signed-in user (null when signed out). Inside the app shell it is always set. */
export function useCurrentUser() {
  return useQuery(sessionQuery).data ?? null;
}

export function useIsAdmin() {
  return useCurrentUser()?.role === 'admin';
}
