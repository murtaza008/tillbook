import { cn } from '@/lib/cn';

export function Kbd({ className, children }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-border-strong bg-surface px-1 font-mono text-xs font-medium text-fg-secondary shadow-[0_1px_0_var(--color-border-strong)]',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
