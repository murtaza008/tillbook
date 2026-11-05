import { Tabs as T } from 'radix-ui';
import { cn } from '@/lib/cn';

export const Tabs = T.Root;
export const TabsContent = T.Content;

/** Underline tabs for page sections. */
export function TabsList({ className, ...props }) {
  return (
    <T.List
      className={cn('flex items-center gap-5 border-b border-border', className)}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }) {
  return (
    <T.Trigger
      className={cn(
        '-mb-px inline-flex h-9 items-center gap-1.5 border-b-2 border-transparent text-base font-medium text-fg-muted',
        'transition-colors duration-150 hover:text-fg',
        'data-[state=active]:border-accent data-[state=active]:text-fg',
        className,
      )}
      {...props}
    />
  );
}

/** Compact segmented control (e.g. "30 days | 12 months", "Amount | %"). */
export function SegmentedList({ className, ...props }) {
  return (
    <T.List
      className={cn(
        'inline-flex h-8 items-center gap-0.5 rounded-md border border-border bg-subtle p-0.5',
        className,
      )}
      {...props}
    />
  );
}

export function SegmentedTrigger({ className, ...props }) {
  return (
    <T.Trigger
      className={cn(
        'inline-flex h-full items-center rounded-sm px-2.5 text-sm font-medium text-fg-muted',
        'transition-colors duration-150 hover:text-fg',
        'data-[state=active]:bg-surface data-[state=active]:text-fg data-[state=active]:ring-1 data-[state=active]:ring-border',
        className,
      )}
      {...props}
    />
  );
}
