import { useEffect, useRef, useState } from 'react';

const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));
const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A number that counts to its new value: up from zero when it first appears, then from the
 * old value whenever it changes (a sale comes in, a filter changes). Formatting is the
 * caller's, so money, counts and percentages all work. Tabular figures keep the width
 * steady while it counts.
 */
export function AnimatedNumber({ value, format = String, duration = 900, className }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  const from = useRef(reducedMotion() ? value : 0);

  useEffect(() => {
    if (reducedMotion() || !Number.isFinite(value)) {
      from.current = value;
      setShown(value);
      return undefined;
    }
    const start = from.current;
    const began = performance.now();
    let frame = requestAnimationFrame(function step(time) {
      const progress = Math.min(1, (time - began) / duration);
      const current = start + (value - start) * easeOutExpo(progress);
      from.current = current;
      setShown(current);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  const settled = shown === value;
  return (
    // data-value always holds the final number, whatever is on screen mid-count.
    <span className={className} style={{ fontVariantNumeric: 'tabular-nums' }} data-value={value}>
      {format(settled ? value : Math.round(shown))}
    </span>
  );
}
