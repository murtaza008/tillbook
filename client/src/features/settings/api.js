import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const settingsKeys = { all: ['settings'] };

/** Shop basics every signed-in user can read: name, currency, tax rate, receipt text. */
export const settingsQuery = queryOptions({
  queryKey: settingsKeys.all,
  queryFn: ({ signal }) => api.get('/settings', { signal }).then((r) => r.data),
  staleTime: 5 * 60_000,
});

export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values) => api.patch('/settings', values).then((r) => r.data),
    onSuccess: (settings) => {
      queryClient.setQueryData(settingsKeys.all, settings);
      // Prices and reports are formatted with the currency: redraw everything.
      queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'settings' });
    },
  });
}
