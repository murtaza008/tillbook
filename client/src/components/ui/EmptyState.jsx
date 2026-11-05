import { cn } from '@/lib/cn';

/** One line saying what goes here, plus at most one primary action. No illustrations. */
export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 px-6 py-14 text-center',
        className,
      )}
    >
      {Icon && (
        <span className="grid size-9 place-items-center rounded-md border border-border bg-surface text-fg-muted">
          <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
        </span>
      )}
      <div className="flex max-w-sm flex-col gap-1">
        <p className="font-medium text-fg">{title}</p>
        {description && <p className="text-fg-muted">{description}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
