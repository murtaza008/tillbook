import { Outlet, useLocation } from 'react-router';
import { Toaster } from '@/components/ui/Toast';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { NavigationProgress } from './NavigationProgress';

export function RootLayout() {
  const { pathname } = useLocation();
  const isMobile = useIsMobile();
  // On the till the bottom right is the Charge button; messages go by the scanner field.
  const toastsOnTop = isMobile || pathname.startsWith('/pos');
  return (
    <>
      <NavigationProgress />
      <Outlet />
      <Toaster position={toastsOnTop ? 'top-center' : 'bottom-right'} />
    </>
  );
}
