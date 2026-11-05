import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        // Don't hammer the API on 4xx; network errors get a few tries (cold starts).
        if (error?.status >= 400 && error?.status < 500) return false;
        return failureCount < (error?.isNetwork ? 4 : 1);
      },
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    },
    mutations: { retry: false },
  },
});
