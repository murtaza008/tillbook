import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** The browser's time zone decides which day a sale belongs to. */
export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const dashboardQuery = (tz) =>
  queryOptions({
    queryKey: ['dashboard', tz],
    queryFn: ({ signal }) => api.get('/dashboard', { query: { tz }, signal }).then((r) => r.data),
    staleTime: 30_000,
    // Live events refresh it; this is only a fallback if the socket is down.
    refetchInterval: 5 * 60_000,
  });

export const salesReportQuery = (params) =>
  queryOptions({
    queryKey: ['reports', 'sales', params],
    queryFn: ({ signal }) =>
      api.get('/reports/sales', { query: params, signal }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });

export const productReportQuery = (params) =>
  queryOptions({
    queryKey: ['reports', 'products', params],
    queryFn: ({ signal }) =>
      api.get('/reports/products', { query: params, signal }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });
