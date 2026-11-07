import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const settingsKeys = { all: ['settings'] };

/** Shop basics every signed-in user can read: name, currency, tax rate, receipt text. */
export const settingsQuery = queryOptions({
  queryKey: settingsKeys.all,
  queryFn: ({ signal }) => api.get('/settings', { signal }).then((r) => r.data),
  staleTime: 5 * 60_000,
});
