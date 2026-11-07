import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const posKeys = {
  catalog: ['pos', 'catalog'],
};
export const saleKeys = {
  all: ['sales'],
  detail: (id) => ['sales', 'detail', id],
};
export const customerKeys = {
  all: ['customers'],
  search: (q) => ['customers', 'search', q],
};

/**
 * The till's product catalogue. Refreshed in the background every minute and on focus;
 * the server answers 304 when nothing changed. Live pushes arrive in phase 9.
 */
export const posCatalogQuery = queryOptions({
  queryKey: posKeys.catalog,
  queryFn: ({ signal }) => api.get('/pos/catalog', { signal }).then((r) => r.data),
  staleTime: 20_000,
  refetchInterval: 60_000,
  refetchOnWindowFocus: true,
});

export const saleQuery = (id) =>
  queryOptions({
    queryKey: saleKeys.detail(id),
    queryFn: ({ signal }) => api.get(`/sales/${id}`, { signal }).then((r) => r.data),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
  });

export const customerSearchQuery = (q) =>
  queryOptions({
    queryKey: customerKeys.search(q),
    queryFn: ({ signal }) =>
      api.get('/customers', { query: { q, limit: 8 }, signal }).then((r) => r.data),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

/** Take the sold quantities off the cached catalogue straight away. */
function subtractSold(catalog, sale) {
  if (!catalog) return catalog;
  const sold = new Map(sale.lines.map((l) => [l.product, l.quantity]));
  return {
    ...catalog,
    products: catalog.products.map((p) =>
      sold.has(p.id) ? { ...p, stock: p.stock - sold.get(p.id) } : p,
    ),
  };
}

export function useCreateSale() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/sales', body),
    onSuccess: ({ data: sale, replayed }) => {
      queryClient.setQueryData(saleKeys.detail(sale.id), sale);
      if (!replayed) queryClient.setQueryData(posKeys.catalog, (old) => subtractSold(old, sale));
      // Everything that shows stock or sales is now out of date.
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: saleKeys.all, refetchType: 'none' });
    },
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values) => api.post('/customers', values).then((r) => r.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customerKeys.all }),
  });
}
