import { createBrowserRouter, Navigate } from 'react-router';
import { RouteError } from './RouteError';

/** Lazy route helper: each page is its own chunk. */
const page = (load) => async () => {
  const { default: Component } = await load();
  return { Component };
};

const appRoutes = [
  { path: 'dashboard', lazy: page(() => import('@/pages/Dashboard')) },
  { path: 'pos', lazy: page(() => import('@/pages/Pos')) },
  { path: 'sales', lazy: page(() => import('@/pages/Sales')) },
  { path: 'returns', lazy: page(() => import('@/pages/Returns')) },
  { path: 'products', lazy: page(() => import('@/pages/Products')) },
  { path: 'stock', lazy: page(() => import('@/pages/Stock')) },
  { path: 'customers', lazy: page(() => import('@/pages/Customers')) },
  { path: 'reports', lazy: page(() => import('@/pages/Reports')) },
  { path: 'activity', lazy: page(() => import('@/pages/Activity')) },
  { path: 'settings', lazy: page(() => import('@/pages/Settings')) },
];

if (import.meta.env.DEV) {
  appRoutes.push({ path: 'dev/ui', lazy: page(() => import('@/pages/dev/UiPreview')) });
}

export const router = createBrowserRouter([
  // Landing page arrives in phase 11, login in phase 1.
  { path: '/', element: <Navigate to="/dashboard" replace /> },
  {
    // The shell is its own chunk so public pages (landing, login) stay light.
    lazy: async () => {
      const { AppShell } = await import('@/components/layout/AppShell');
      return { Component: AppShell };
    },
    ErrorBoundary: RouteError,
    HydrateFallback: () => null,
    children: appRoutes,
  },
  { path: '*', lazy: page(() => import('@/pages/NotFound')) },
]);
