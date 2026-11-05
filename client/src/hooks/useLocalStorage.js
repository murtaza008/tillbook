import { useCallback, useSyncExternalStore } from 'react';

const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

function read(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/** JSON value in localStorage, shared across components and tabs. */
export function useLocalStorage(key, fallback) {
  const subscribe = useCallback(
    (onChange) => {
      listeners.add(onChange);
      const onStorage = (event) => event.key === key && onChange();
      window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(onChange);
        window.removeEventListener('storage', onStorage);
      };
    },
    [key],
  );

  const raw = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(key),
    () => null,
  );
  const value = raw === null ? fallback : read(key, fallback);

  const setValue = useCallback(
    (next) => {
      const resolved = typeof next === 'function' ? next(read(key, fallback)) : next;
      if (resolved === undefined) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, JSON.stringify(resolved));
      emit();
    },
    // fallback is intentionally excluded: callers pass literals.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );

  return [value, setValue];
}
