import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { customerKeys } from '@/features/pos/api';
import { api } from '@/lib/api';

export { customerKeys };
const detailKey = (id) => ['customers', 'detail', id];

export const customersListQuery = (params) =>
  queryOptions({
    queryKey: ['customers', 'list', params],
    queryFn: ({ signal }) => api.get('/customers', { query: params, signal }),
    placeholderData: keepPreviousData,
  });

export const customerQuery = (id) =>
  queryOptions({
    queryKey: detailKey(id),
    queryFn: ({ signal }) => api.get(`/customers/${id}`, { signal }).then((r) => r.data),
    enabled: Boolean(id),
  });

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: customerKeys.all });
}

export function useSaveCustomer() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, values }) =>
      (id ? api.patch(`/customers/${id}`, values) : api.post('/customers', values)).then(
        (r) => r.data,
      ),
    onSuccess: (customer) => {
      if (customer.summary) queryClient.setQueryData(detailKey(customer.id), customer);
      return invalidate();
    },
  });
}

export function useDeleteCustomer() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (customer) => api.delete(`/customers/${customer.id}`),
    onSuccess: invalidate,
  });
}

export function useRestoreCustomer() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id) => api.post(`/customers/${id}/restore`).then((r) => r.data),
    onSuccess: invalidate,
  });
}
