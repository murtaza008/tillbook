import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { posKeys, saleKeys } from '@/features/pos/api';

export { saleKeys };
export const returnKeys = {
  all: ['returns'],
  list: (params) => ['returns', 'list', params],
  detail: (id) => ['returns', 'detail', id],
};

export const salesListQuery = (params) =>
  queryOptions({
    queryKey: ['sales', 'list', params],
    queryFn: ({ signal }) => api.get('/sales', { query: params, signal }),
    placeholderData: keepPreviousData,
  });

export const saleCashiersQuery = queryOptions({
  queryKey: ['sales', 'cashiers'],
  queryFn: ({ signal }) => api.get('/sales/cashiers', { signal }).then((r) => r.data),
  staleTime: 5 * 60_000,
});

export const returnsListQuery = (params) =>
  queryOptions({
    queryKey: returnKeys.list(params),
    queryFn: ({ signal }) => api.get('/returns', { query: params, signal }),
    placeholderData: keepPreviousData,
  });

export const returnQuery = (id) =>
  queryOptions({
    queryKey: returnKeys.detail(id),
    queryFn: ({ signal }) => api.get(`/returns/${id}`, { signal }).then((r) => r.data),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
  });

/** Find one invoice by its number ("INV-000123", "123"). Resolves with the sale row or null. */
export async function findInvoice(input) {
  const raw = input.trim().toUpperCase();
  const invoiceNo = /^\d+$/.test(raw) ? `INV-${raw.padStart(6, '0')}` : raw;
  const res = await api.get('/sales', { query: { q: invoiceNo, limit: 5 } });
  return res.data.find((s) => s.invoiceNo === invoiceNo) ?? null;
}

export function useCreateReturn(saleId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post(`/sales/${saleId}/returns`, body).then((r) => r.data),
    onSuccess: (ret) => {
      queryClient.setQueryData(returnKeys.detail(ret.id), ret);
      // Stock went up and the sale changed: refresh everything that shows them.
      queryClient.invalidateQueries({ queryKey: saleKeys.all });
      queryClient.invalidateQueries({ queryKey: returnKeys.all });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: posKeys.catalog });
    },
  });
}
