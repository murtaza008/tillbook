import { cn } from '@/lib/cn';

/** The Tillbook mark: a till receipt with a torn edge, a T printed on it. */
export function LogoMark({ size = 28, className }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <rect width="32" height="32" rx="8" fill="var(--c-accent)" />
      <path d="M10 8h12v14.5l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z" fill="var(--c-on-accent)" />
      <path
        d="M13 12.25h6M16 12.25v6"
        stroke="var(--c-accent)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo({ className, size = 28 }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark size={size} />
      <span className="text-md font-semibold tracking-tight">Tillbook</span>
    </span>
  );
}
