import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const stockKeys = {
  all: ['stock'],
  summary: ['stock', 'summary'],
  low: ['stock', 'low'],
  movements: (params) => ['stock', 'movements', params],
  receipts: (params) => ['stock', 'receipts', params],
  receipt: (id) => ['stock', 'receipt', id],
  productMovements: (id) => ['products', 'movements', id],
};

export const stockSummaryQuery = queryOptions({
  queryKey: stockKeys.summary,
  queryFn: ({ signal }) => api.get('/stock/summary', { signal }).then((r) => r.data),
  staleTime: 30_000,
  refetchInterval: 60_000,
});

export const lowStockQuery = queryOptions({
  queryKey: stockKeys.low,
  queryFn: ({ signal }) =>
    api.get('/stock/low', { query: { limit: 200 }, signal }).then((r) => r.data),
});

export const movementsQuery = (params) =>
  queryOptions({
    queryKey: stockKeys.movements(params),
    queryFn: ({ signal }) => api.get('/stock/movements', { query: params, signal }),
    placeholderData: keepPreviousData,
  });

export const receiptsQuery = (params) =>
  queryOptions({
    queryKey: stockKeys.receipts(params),
    queryFn: ({ signal }) => api.get('/stock/receipts', { query: params, signal }),
    placeholderData: keepPreviousData,
  });

export const receiptQuery = (id) =>
  queryOptions({
    queryKey: stockKeys.receipt(id),
    queryFn: ({ signal }) => api.get(`/stock/receipts/${id}`, { signal }).then((r) => r.data),
    enabled: Boolean(id),
  });

export const productMovementsQuery = (id) =>
  queryOptions({
    queryKey: stockKeys.productMovements(id),
    queryFn: ({ signal }) => api.get(`/products/${id}/movements`, { signal }).then((r) => r.data),
    enabled: Boolean(id),
  });

/** Stock changes touch products (stock, cost), the ledger and the low-stock badge. */
function useInvalidateStock() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['stock'] }),
      queryClient.invalidateQueries({ queryKey: ['products'] }),
    ]);
}

export function useReceiveStock() {
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: (values) => api.post('/stock/receipts', values).then((r) => r.data),
    onSuccess: invalidate,
  });
}

export function useAdjustStock() {
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: (values) => api.post('/stock/adjustments', values).then((r) => r.data),
    onSuccess: invalidate,
  });
}
