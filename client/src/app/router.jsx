import { createBrowserRouter, redirect } from 'react-router';
import { BootScreen } from '@/components/layout/BootScreen';
import { RootLayout } from '@/components/layout/RootLayout';
import { getSession, requireAdmin, requireUser, safeNext } from '@/lib/session';
import { homePathForRole } from './navigation';
import { addPreload } from './preload';
import { RouteError } from './RouteError';

/** Lazy route helper: each page is its own chunk. */
const page = (load) => async () => {
  const { default: Component } = await load();
  return { Component };
};

// Staff can open these; everything else is admin-only (checked again on the server).
const appRoutes = [
  { path: 'pos', lazy: page(() => import('@/pages/Pos')) },
  { path: 'sales', lazy: page(() => import('@/pages/Sales')) },
  { path: 'sales/:id', lazy: page(() => import('@/pages/SaleDetail')) },
  { path: 'returns', lazy: page(() => import('@/pages/Returns')) },
  { path: 'products', lazy: page(() => import('@/pages/Products')) },
  {
    path: 'products/import',
    loader: requireAdmin,
    lazy: page(() => import('@/pages/ImportProducts')),
  },
  { path: 'customers', lazy: page(() => import('@/pages/Customers')) },
  { path: 'customers/:id', lazy: page(() => import('@/pages/CustomerDetail')) },

  { path: 'dashboard', loader: requireAdmin, lazy: page(() => import('@/pages/Dashboard')) },
  {
    path: 'stock',
    loader: requireAdmin,
    lazy: page(() => import('@/pages/stock/StockLayout')),
    children: [
      { index: true, lazy: page(() => import('@/pages/stock/Movements')) },
      { path: 'receipts', lazy: page(() => import('@/pages/stock/Receipts')) },
      { path: 'low', lazy: page(() => import('@/pages/stock/LowStock')) },
    ],
  },
  { path: 'reports', loader: requireAdmin, lazy: page(() => import('@/pages/Reports')) },
  { path: 'activity', loader: requireAdmin, lazy: page(() => import('@/pages/Activity')) },
  {
    path: 'settings',
    loader: requireAdmin,
    lazy: page(() => import('@/pages/settings/SettingsLayout')),
    children: [
      { index: true, lazy: page(() => import('@/pages/settings/ShopSettings')) },
      { path: 'users', lazy: page(() => import('@/pages/settings/Users')) },
    ],
  },
];

// Each page (and the default tab of a page with tabs) can be loaded ahead of time.
for (const route of appRoutes) {
  const index = route.children?.find((child) => child.index);
  addPreload(`/${route.path.split('/')[0]}`, route.lazy, index?.lazy);
}

if (import.meta.env.DEV) {
  appRoutes.push({ path: 'dev/ui', lazy: page(() => import('@/pages/dev/UiPreview')) });
}

export const router = createBrowserRouter([
  {
    id: 'root',
    Component: RootLayout,
    HydrateFallback: BootScreen,
    ErrorBoundary: RouteError,
    children: [
      {
        // Public product page; signed-in visitors get an "Open Tillbook" button.
        path: '/',
        lazy: page(() => import('@/pages/Landing')),
      },
      {
        path: '/login',
        loader: async ({ request }) => {
          const user = await getSession();
          if (user) {
            const next = safeNext(new URL(request.url).searchParams.get('next'));
            throw redirect(next ?? homePathForRole(user.role));
          }
          return null;
        },
        lazy: page(() => import('@/pages/Login')),
      },
      {
        // Print-only pages: no app shell, just the document.
        path: '/print/receipt/:id',
        loader: requireUser,
        lazy: page(() => import('@/pages/print/Receipt')),
      },
      {
        path: '/print/return/:id',
        loader: requireUser,
        lazy: page(() => import('@/pages/print/ReturnReceipt')),
      },
      {
        loader: requireUser,
        lazy: async () => {
          const { AppShell } = await import('@/components/layout/AppShell');
          return { Component: AppShell };
        },
        ErrorBoundary: RouteError,
        children: appRoutes,
      },
      { path: '*', lazy: page(() => import('@/pages/NotFound')) },
    ],
  },
]);
