import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const activityListQuery = (params) =>
  queryOptions({
    queryKey: ['activity', 'list', params],
    queryFn: ({ signal }) => api.get('/activity', { query: params, signal }),
    placeholderData: keepPreviousData,
  });

export const activityQuery = (id) =>
  queryOptions({
    queryKey: ['activity', 'detail', id],
    queryFn: ({ signal }) => api.get(`/activity/${id}`, { signal }).then((r) => r.data),
    enabled: Boolean(id),
    staleTime: Infinity,
  });
