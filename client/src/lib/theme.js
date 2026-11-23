import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

/**
 * Light / dark / system theme. The choice is kept in localStorage; index.html applies it
 * before the first paint (keep the two in sync). The theme lives on <html data-theme>, and
 * every colour token in styles/index.css has a value for each.
 */

const KEY = 'tillbook:theme';
const META_COLOR = { light: '#F5F6F5', dark: '#0A0D0C' };
const media = window.matchMedia('(prefers-color-scheme: dark)');
const isPrintPage = () => window.location.pathname.startsWith('/print/');

function readPref() {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

let pref = readPref();
const listeners = new Set();

const resolve = (p) => (p === 'system' ? (media.matches ? 'dark' : 'light') : p);

function apply() {
  const theme = isPrintPage() ? 'light' : resolve(pref);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META_COLOR[theme]);
  listeners.forEach((fn) => fn());
}

media.addEventListener('change', () => {
  if (pref === 'system') apply();
});
// Another tab changed it.
window.addEventListener('storage', (event) => {
  if (event.key === KEY) {
    pref = readPref();
    apply();
  }
});

let snapshot = { pref, theme: resolve(pref) };
const getSnapshot = () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  if (snapshot.pref !== pref || snapshot.theme !== theme) snapshot = { pref, theme };
  return snapshot;
};

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Change the theme. With `from` (the clicked element), the new theme spreads out in a
 * circle from it, using a view transition; otherwise it switches at once.
 */
export function setTheme(next, { from } = {}) {
  const before = resolve(pref);
  pref = next;
  try {
    if (next === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    // Private mode: the choice lasts for this visit only.
  }
  if (!from || !document.startViewTransition || reducedMotion() || resolve(next) === before) {
    apply();
    return;
  }

  const rect = from.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const root = document.documentElement;
  root.classList.add('theme-switching');
  const transition = document.startViewTransition(() => flushSync(apply));
  transition.ready
    .then(() =>
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: 560,
          easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      ),
    )
    .catch(() => {});
  transition.finished.finally(() => root.classList.remove('theme-switching'));
}

/** { pref: 'light' | 'dark' | 'system', theme: 'light' | 'dark' } */
export function useTheme() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
