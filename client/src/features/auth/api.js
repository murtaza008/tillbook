import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { homePathForRole } from '@/app/navigation';
import { api } from '@/lib/api';
import { endSession, safeNext, startSession } from '@/lib/session';

function useAfterSignIn(next) {
  const navigate = useNavigate();
  return ({ user }) => {
    startSession(user);
    navigate(safeNext(next) ?? homePathForRole(user.role), { replace: true });
  };
}

export function useLogin({ next } = {}) {
  return useMutation({
    mutationFn: (values) => api.post('/auth/login', values),
    onSuccess: useAfterSignIn(next),
  });
}

export function useDemoLogin({ next } = {}) {
  return useMutation({
    mutationFn: (role) => api.post('/auth/demo', { role }),
    onSuccess: useAfterSignIn(next),
  });
}

export function useLogout() {
  return useMutation({
    mutationFn: () => api.post('/auth/logout'),
    // Sign out locally even if the request fails (offline, server asleep).
    // AppShell sees the empty session and goes to /login.
    onSettled: () => endSession('signed_out'),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (values) => api.post('/auth/password', values),
  });
}
