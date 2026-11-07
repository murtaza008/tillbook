import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const templateUrl = () => api.url('/import/template');

export function useParseFile() {
  return useMutation({
    mutationFn: (file) => {
      const form = new FormData();
      form.append('file', file);
      return api.post('/import/parse', form).then((r) => r.data);
    },
  });
}

export function usePreviewImport() {
  return useMutation({
    mutationFn: (body) => api.post('/import/preview', body).then((r) => r.data),
  });
}

export function useCommitImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/import/commit', body).then((r) => r.data),
    onSuccess: () =>
      Promise.all(
        ['products', 'categories', 'stock'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
}
