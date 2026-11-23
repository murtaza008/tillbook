import { cn } from '@/lib/cn';

/** `interactive`: the card lifts a little on hover (for cards that open something). */
export function Card({ className, interactive = false, ...props }) {
  return (
    <div
      className={cn(
        'rounded-lg border border-border bg-surface shadow-card',
        interactive &&
          'transition-[transform,box-shadow,border-color] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-border-strong hover:shadow-lift',
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ title, description, actions, className }) {
  return (
    <div
      className={cn(
        'flex min-h-12 items-center justify-between gap-3 border-b border-border px-4 py-2.5',
        className,
      )}
    >
      <div className="flex min-w-0 flex-col">
        <h2 className="truncate text-base font-semibold">{title}</h2>
        {description && <p className="text-sm text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, ...props }) {
  return <div className={cn('p-4', className)} {...props} />;
}
