import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const productKeys = {
  all: ['products'],
  list: (params) => ['products', 'list', params],
  detail: (id) => ['products', 'detail', id],
  priceHistory: (id) => ['products', 'price-history', id],
  sales: (id) => ['products', 'sales', id],
  brands: ['products', 'brands'],
};
export const categoryKeys = { all: ['categories'] };

export const productsListQuery = (params) =>
  queryOptions({
    queryKey: productKeys.list(params),
    queryFn: ({ signal }) => api.get('/products', { query: params, signal }),
    placeholderData: keepPreviousData,
  });

export const productQuery = (id) =>
  queryOptions({
    queryKey: productKeys.detail(id),
    queryFn: ({ signal }) => api.get(`/products/${id}`, { signal }).then((r) => r.data),
    enabled: Boolean(id),
  });

export const priceHistoryQuery = (id) =>
  queryOptions({
    queryKey: productKeys.priceHistory(id),
    queryFn: ({ signal }) =>
      api.get(`/products/${id}/price-history`, { signal }).then((r) => r.data),
    enabled: Boolean(id),
  });

export const productSalesQuery = (id) =>
  queryOptions({
    queryKey: productKeys.sales(id),
    queryFn: ({ signal }) => api.get(`/products/${id}/sales`, { signal }).then((r) => r.data),
    enabled: Boolean(id),
  });

export const brandsQuery = queryOptions({
  queryKey: productKeys.brands,
  queryFn: ({ signal }) => api.get('/products/brands', { signal }).then((r) => r.data),
  staleTime: 5 * 60_000,
});

export const categoriesQuery = queryOptions({
  queryKey: categoryKeys.all,
  queryFn: ({ signal }) => api.get('/categories', { signal }).then((r) => r.data),
  staleTime: 5 * 60_000,
});

function useInvalidateCatalog() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: productKeys.all }),
      queryClient.invalidateQueries({ queryKey: categoryKeys.all }),
    ]);
}

export function useSaveProduct() {
  const invalidate = useInvalidateCatalog();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }) =>
      (id ? api.patch(`/products/${id}`, values) : api.post('/products', values)).then(
        (r) => r.data,
      ),
    onSuccess: (product) => {
      queryClient.setQueryData(productKeys.detail(product.id), product);
      return invalidate();
    },
  });
}

/** Optimistic: the row disappears at once and comes back if the server refuses. */
export function useDeleteProduct() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateCatalog();
  return useMutation({
    mutationFn: (product) => api.delete(`/products/${product.id}`),
    onMutate: async (product) => {
      await queryClient.cancelQueries({ queryKey: ['products', 'list'] });
      const snapshot = queryClient.getQueriesData({ queryKey: ['products', 'list'] });
      queryClient.setQueriesData({ queryKey: ['products', 'list'] }, (old) =>
        old?.data
          ? {
              ...old,
              data: old.data.filter((p) => p.id !== product.id),
              total: Math.max(0, old.total - 1),
            }
          : old,
      );
      return { snapshot };
    },
    onError: (_err, _product, context) => {
      for (const [key, data] of context?.snapshot ?? []) queryClient.setQueryData(key, data);
    },
    onSettled: invalidate,
  });
}

export function useRestoreProduct() {
  const invalidate = useInvalidateCatalog();
  return useMutation({
    mutationFn: (id) => api.post(`/products/${id}/restore`).then((r) => r.data),
    onSuccess: invalidate,
  });
}

export function useSaveCategory() {
  const invalidate = useInvalidateCatalog();
  return useMutation({
    mutationFn: ({ id, name }) =>
      (id ? api.patch(`/categories/${id}`, { name }) : api.post('/categories', { name })).then(
        (r) => r.data,
      ),
    onSuccess: invalidate,
  });
}

export function useDeleteCategory() {
  const invalidate = useInvalidateCatalog();
  return useMutation({
    mutationFn: (id) => api.delete(`/categories/${id}`),
    onSuccess: invalidate,
  });
}
