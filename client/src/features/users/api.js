import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const usersKeys = {
  all: ['users'],
  list: (params) => ['users', 'list', params],
};

export const usersListQuery = (params) =>
  queryOptions({
    queryKey: usersKeys.list(params),
    queryFn: ({ signal }) => api.get('/users', { query: params, signal }),
    placeholderData: keepPreviousData,
  });

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values) => api.post('/users', values).then((r) => r.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usersKeys.all }),
  });
}

/** Optimistic: the row updates immediately and rolls back if the server refuses. */
export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }) => api.patch(`/users/${id}`, values).then((r) => r.data),
    onMutate: async ({ id, values }) => {
      await queryClient.cancelQueries({ queryKey: usersKeys.all });
      const snapshot = queryClient.getQueriesData({ queryKey: usersKeys.all });
      // eslint-disable-next-line no-unused-vars
      const { password, ...visible } = values;
      queryClient.setQueriesData({ queryKey: usersKeys.all }, (old) =>
        old?.data
          ? { ...old, data: old.data.map((u) => (u.id === id ? { ...u, ...visible } : u)) }
          : old,
      );
      return { snapshot };
    },
    onError: (_err, _vars, context) => {
      for (const [key, data] of context?.snapshot ?? []) queryClient.setQueryData(key, data);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: usersKeys.all }),
  });
}
