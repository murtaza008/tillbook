import { cn } from '@/lib/cn';

/** Low-level table parts. DataTable builds on these; static tables can use them directly. */
export function TableContainer({ className, ...props }) {
  return (
    <div
      className={cn(
        'relative scrollbar-thin overflow-auto rounded-lg border border-border bg-surface',
        className,
      )}
      {...props}
    />
  );
}

export function Table({ className, ...props }) {
  return (
    <table
      className={cn('w-full border-separate border-spacing-0 text-base', className)}
      {...props}
    />
  );
}

export function THead({ className, sticky = true, ...props }) {
  return <thead className={cn(sticky && 'sticky top-0 z-10', className)} {...props} />;
}

export function TBody(props) {
  return <tbody {...props} />;
}

export function TR({ className, interactive = false, selected = false, ...props }) {
  return (
    <tr
      data-selected={selected || undefined}
      className={cn(
        'group/row',
        interactive &&
          'cursor-pointer transition-colors duration-150 hover:bg-hover focus-visible:bg-hover focus-visible:outline-offset-[-2px]',
        // An accent edge on the row under the pointer.
        interactive &&
          '[&>td:first-child]:transition-shadow [&>td:first-child]:duration-150 hover:[&>td:first-child]:shadow-[inset_2px_0_0_var(--c-accent)]',
        selected && 'bg-accent-tint/60',
        className,
      )}
      {...props}
    />
  );
}

export function TH({ className, align = 'left', ...props }) {
  return (
    <th
      scope="col"
      className={cn(
        'h-9 border-b border-border bg-subtle px-3 text-sm font-medium whitespace-nowrap text-fg-secondary first:pl-4 last:pr-4',
        align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left',
        className,
      )}
      {...props}
    />
  );
}

export function TD({ className, align = 'left', numeric = false, ...props }) {
  return (
    <td
      className={cn(
        'h-10 border-b border-border px-3 align-middle group-last/row:border-b-0 first:pl-4 last:pr-4',
        (align === 'right' || numeric) && 'text-right',
        numeric && 'tabular-nums',
        align === 'center' && 'text-center',
        className,
      )}
      {...props}
    />
  );
}
