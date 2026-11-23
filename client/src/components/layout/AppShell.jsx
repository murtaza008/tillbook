import { lazy, Suspense, useEffect, useState } from 'react';
import { Dialog as D } from 'radix-ui';
import { Navigate, Outlet, useLocation } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { navForRole } from '@/app/navigation';
import { preloadRoute } from '@/app/preload';
import { TooltipProvider } from '@/components/ui/Tooltip';
import { ChangePasswordDialog } from '@/features/auth/ChangePasswordDialog';
import { settingsQuery } from '@/features/settings/api';
import { stockSummaryQuery } from '@/features/stock/api';
import { useLogout } from '@/features/auth/api';
import { useHotkey } from '@/hooks/useHotkey';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useIsDesktopWide, useIsMobile } from '@/hooks/useMediaQuery';
import { useRealtime } from '@/lib/realtime';
import { sessionEndReason } from '@/lib/session';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { PageSkeleton } from './PageSkeleton';
import { ServerStatusBanner } from './ServerStatusBanner';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

// The palette (cmdk) is its own chunk, preloaded when the browser is idle so the first
// Ctrl+K opens instantly and no typed characters are lost.
const loadPalette = () => import('./CommandPalette');
const CommandPalette = lazy(() => loadPalette().then((m) => ({ default: m.CommandPalette })));

export function AppShell() {
  const user = useCurrentUser();
  const isMobile = useIsMobile();
  const isWide = useIsDesktopWide();
  // null = automatic: expanded on wide screens, icons-only on tablets.
  const [sidebarPref, setSidebarPref] = useLocalStorage('tillbook:sidebar-collapsed', null);
  const collapsed = sidebarPref ?? !isWide;
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpenState] = useState(false);
  const [paletteLoaded, setPaletteLoaded] = useState(false);
  const setPaletteOpen = (next) => {
    setPaletteLoaded(true);
    setPaletteOpenState(next);
  };

  const [passwordOpen, setPasswordOpen] = useState(false);
  // Low-stock count for the sidebar badge (admins only; the endpoint is admin-only).
  const stockSummary = useQuery({ ...stockSummaryQuery, enabled: user?.role === 'admin' });
  const settings = useQuery(settingsQuery);
  const logout = useLogout();
  const location = useLocation();

  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 1500));
    const cancel = window.cancelIdleCallback ?? clearTimeout;
    const handle = idle(() => {
      loadPalette();
      // Every page this user can open, so moving around the app never waits for code.
      for (const item of navForRole(user?.role)) preloadRoute(item.to);
    });
    return () => cancel(handle);
  }, [user?.role]);

  // Live updates (sales, returns, stock) while signed in.
  useRealtime(user?.id);

  useHotkey('mod+k', (event) => {
    event.preventDefault();
    setPaletteOpen(!paletteOpen);
  });

  // Session ended while the app was open. After an expiry, come back to the same page;
  // after a deliberate sign-out, don't.
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    const to = sessionEndReason() === 'signed_out' ? '/login' : `/login?next=${next}`;
    return <Navigate to={to} replace />;
  }

  // Tooltips only exist inside the app, so their code stays out of the landing page.
  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={200}>
      <div className="flex h-dvh overflow-hidden">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>

        {!isMobile && (
          <Sidebar
            role={user.role}
            shop={settings.data}
            collapsed={collapsed}
            onToggle={() => setSidebarPref(!collapsed)}
            stock={stockSummary.data}
          />
        )}

        {isMobile && (
          <D.Root open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
            <D.Portal>
              <D.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
              <D.Content
                aria-describedby={undefined}
                className="fixed inset-y-0 left-0 z-50 shadow-dialog data-[state=closed]:animate-nav-out data-[state=open]:animate-nav-in"
              >
                <D.Title className="sr-only">Navigation</D.Title>
                <Sidebar
                  role={user.role}
                  shop={settings.data}
                  collapsed={false}
                  stock={stockSummary.data}
                  onNavigate={() => setMobileNavOpen(false)}
                  className="w-64 bg-surface"
                />
              </D.Content>
            </D.Portal>
          </D.Root>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <ServerStatusBanner />
          <TopBar
            user={user}
            lowStockCount={stockSummary.data?.lowStock ?? 0}
            onOpenPalette={() => setPaletteOpen(true)}
            onOpenMenu={isMobile ? () => setMobileNavOpen(true) : undefined}
            onSignOut={() => logout.mutate()}
            onChangePassword={() => setPasswordOpen(true)}
          />
          <main
            id="main"
            tabIndex={-1}
            className="min-h-0 flex-1 scrollbar-thin overflow-y-auto focus:outline-none"
          >
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </main>
        </div>

        <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} user={user} />

        {paletteLoaded && (
          <Suspense fallback={null}>
            <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} role={user.role} />
          </Suspense>
        )}
      </div>
    </TooltipProvider>
  );
}
