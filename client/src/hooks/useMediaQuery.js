import { useSyncExternalStore } from 'react';

export function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Tailwind breakpoints: md 768, lg 1024, xl 1280. */
export const useIsMobile = () => !useMediaQuery('(min-width: 768px)');
export const useIsDesktopWide = () => useMediaQuery('(min-width: 1280px)');
