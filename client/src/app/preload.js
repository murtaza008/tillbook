/**
 * Load a page's code before it's opened, so navigating feels instant. The router registers
 * each page's loaders by its first path segment ("/sales" covers the list and the detail);
 * the app shell preloads every page the user can open once the browser is idle, and nav
 * links preload on hover in case that hasn't happened yet.
 */
const loaders = new Map();
const started = new Set();

export function addPreload(path, ...load) {
  loaders.set(path, [...(loaders.get(path) ?? []), ...load.filter(Boolean)]);
}

export function preloadRoute(to) {
  const top = `/${to.split(/[?#]/)[0].split('/')[1] ?? ''}`;
  if (started.has(top)) return;
  started.add(top);
  for (const load of loaders.get(top) ?? []) {
    load().catch(() => started.delete(top)); // offline: try again next time
  }
}
