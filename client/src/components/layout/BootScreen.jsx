import { useEffect, useState } from 'react';
import { Spinner } from '@/components/ui/Spinner';

/**
 * First paint while the session is checked. Stays blank-calm for a moment, then explains
 * a slow start instead of showing an error (free hosting sleeps when idle).
 */
export function BootScreen() {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const timers = [setTimeout(() => setStage(1), 900), setTimeout(() => setStage(2), 6000)];
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-6">
      <div className="flex max-w-xs flex-col items-center gap-3 text-center" role="status">
        <span className="text-lg font-semibold tracking-tight">Tillbook</span>
        <div
          className={`flex flex-col items-center gap-2 transition-opacity duration-300 ${stage ? 'opacity-100' : 'opacity-0'}`}
        >
          <span className="flex items-center gap-2 text-fg-secondary">
            <Spinner className="size-3.5 text-fg-muted" label="Connecting" />
            Connecting to server…
          </span>
          {stage === 2 && (
            <p className="text-sm text-fg-muted">
              The demo server sleeps when nobody is using it. Waking it up can take up to a minute.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
