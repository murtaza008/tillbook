import { Spinner } from '@/components/ui/Spinner';
import { useServerStatus } from '@/hooks/useServerStatus';

/** Calm notice while the API can't be reached (cold start, network drop). */
export function ServerStatusBanner() {
  const { online, attempts } = useServerStatus();
  if (online) return null;

  return (
    <div
      role="status"
      className="flex h-8 shrink-0 items-center justify-center gap-2 border-b border-border bg-subtle text-sm text-fg-secondary"
    >
      <Spinner className="size-3.5 text-fg-muted" label="Connecting" />
      Connecting to server…
      {attempts > 1 && (
        <span className="hidden text-fg-muted sm:inline">
          The server may be starting up, or your connection dropped. Retrying…
        </span>
      )}
    </div>
  );
}
