import { useEffect } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

/**
 * Inertial scrolling on the landing page only (the app keeps native scrolling, which is
 * what people expect in a work tool). Off for reduced motion.
 */
let lenis = null;

export function useSmoothScroll(enabled) {
  useEffect(() => {
    if (!enabled) return undefined;
    lenis = new Lenis({ autoRaf: true, lerp: 0.11, anchors: { offset: -56 } });
    return () => {
      lenis?.destroy();
      lenis = null;
    };
  }, [enabled]);
}

/** Scroll to a position (px) or an element, smoothly when Lenis is running. */
export function scrollToTarget(target, { immediate = false } = {}) {
  if (lenis) {
    lenis.scrollTo(target, { immediate, duration: 1.4 });
    return;
  }
  const top = typeof target === 'number' ? target : target.getBoundingClientRect().top + scrollY;
  window.scrollTo({ top, behavior: immediate ? 'auto' : 'smooth' });
}
