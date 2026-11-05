import { useNavigation } from 'react-router';

/** Thin bar at the top while a route chunk or loader is pending. */
export function NavigationProgress() {
  const busy = useNavigation().state !== 'idle';
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 overflow-hidden transition-opacity duration-200 ${busy ? 'opacity-100 delay-150' : 'opacity-0'}`}
    >
      <div className="h-full w-2/5 animate-progress bg-accent" />
    </div>
  );
}
