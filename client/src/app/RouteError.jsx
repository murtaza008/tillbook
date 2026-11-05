import { isRouteErrorResponse, useRouteError } from 'react-router';
import { Button } from '@/components/ui/Button';

/** Shown when a route chunk fails to load (e.g. after a deploy) or a page throws. */
export function RouteError() {
  const error = useRouteError();
  const chunkFailed =
    error instanceof TypeError &&
    /dynamically imported module|Failed to fetch/i.test(error.message);

  const title = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : chunkFailed
      ? 'A newer version is available'
      : 'This page failed to load';
  const message = chunkFailed
    ? 'Tillbook was updated while this tab was open. Reload to get the latest version.'
    : 'Reload the page. If it keeps happening, go back to the dashboard.';

  return (
    <div className="grid h-full min-h-[60vh] place-items-center px-6">
      <div className="flex max-w-sm flex-col items-start gap-3">
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="text-fg-secondary">{message}</p>
        <div className="mt-1 flex gap-2">
          <Button variant="primary" onClick={() => window.location.reload()}>
            Reload page
          </Button>
          <Button variant="ghost" onClick={() => window.location.assign('/dashboard')}>
            Go to dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
