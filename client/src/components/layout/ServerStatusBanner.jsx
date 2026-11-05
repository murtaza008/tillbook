import { Spinner } from '@/components/ui/Spinner';
import { useServerStatus } from '@/hooks/useServerStatus';

/** Calm notice while the API wakes up from a free-hosting cold start. */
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
          The demo server sleeps when idle and can take up to a minute to wake.
        </span>
      )}
    </div>
  );
}
