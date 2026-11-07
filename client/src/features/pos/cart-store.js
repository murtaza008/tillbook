import { useSyncExternalStore } from 'react';
import { emptyCart, sanitizeCart } from './cart';

/**
 * One cart per signed-in user, kept in localStorage so a refresh, a crash or a closed tab
 * never loses a sale in progress. Other tabs see changes through the storage event.
 */
const stores = new Map();

function load(key) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? sanitizeCart(JSON.parse(raw)) : emptyCart();
  } catch {
    return emptyCart();
  }
}

function createStore(key) {
  let state = load(key);
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());

  window.addEventListener('storage', (event) => {
    if (event.key !== key) return;
    state = load(key);
    emit();
  });

  return {
    get: () => state,
    set(next) {
      if (next === state) return;
      state = next;
      try {
        window.localStorage.setItem(key, JSON.stringify(state));
      } catch {
        // Storage full or blocked: the cart still works for this page view.
      }
      emit();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export function getCartStore(userId) {
  const key = `tillbook:pos-cart:${userId}`;
  if (!stores.has(key)) stores.set(key, createStore(key));
  return stores.get(key);
}

/** [cart, store] for the current user. Update with store.set(reducer(store.get(), …)). */
export function useCart(userId) {
  const store = getCartStore(userId);
  const cart = useSyncExternalStore(store.subscribe, store.get, store.get);
  return [cart, store];
}
