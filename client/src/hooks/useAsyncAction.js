import { useState } from 'react';
import { toast } from '@/components/ui/Toast';

/**
 * Wrap a one-off async action (print, download): [run, pending]. Ignores repeat clicks while
 * running and turns a failure into an error toast.
 */
export function useAsyncAction(action, { toastId } = {}) {
  const [pending, setPending] = useState(false);
  const run = async (...args) => {
    if (pending) return;
    setPending(true);
    try {
      await action(...args);
    } catch (error) {
      toast.error(error.message, toastId ? { id: toastId } : undefined);
    } finally {
      setPending(false);
    }
  };
  return [run, pending];
}
