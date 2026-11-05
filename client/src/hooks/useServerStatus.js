import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

/**
 * Pings /health. While the API is asleep (free hosting cold start) the query keeps
 * retrying, and the UI shows a calm "Connecting to server…" state instead of errors.
 */
export function useServerStatus() {
  const query = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => api.get('/health', { signal }),
    retry: true,
    retryDelay: (attempt) => Math.min(1500 * 1.5 ** attempt, 6000),
    staleTime: 60_000,
    refetchInterval: (q) => (q.state.status === 'success' ? false : 5000),
  });

  return {
    online: query.isSuccess,
    connecting: query.isPending || (query.isError && query.isFetching),
    attempts: query.failureCount,
  };
}
