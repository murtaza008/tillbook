import { Outlet } from 'react-router';
import { NavigationProgress } from './NavigationProgress';

export function RootLayout() {
  return (
    <>
      <NavigationProgress />
      <Outlet />
    </>
  );
}
