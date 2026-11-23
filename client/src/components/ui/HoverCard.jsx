import { HoverCard as H } from 'radix-ui';
import { cn } from '@/lib/cn';

/**
 * Rich preview on hover: a product, an invoice, a customer, a number's breakdown.
 * Extra detail for mouse users only (Radix hover cards don't open from the keyboard), so
 * whatever it shows must also be reachable by following the link or opening the row.
 *
 *   <HoverCard content={<ProductPreview id={id} />}>
 *     <a href="…">USB-C cable</a>
 *   </HoverCard>
 */
export function HoverCard({
  content,
  children,
  side = 'bottom',
  align = 'start',
  openDelay = 320,
  closeDelay = 120,
  className,
  disabled,
  onOpenChange,
}) {
  if (disabled || !content) return children;
  return (
    <H.Root openDelay={openDelay} closeDelay={closeDelay} onOpenChange={onOpenChange}>
      <H.Trigger asChild>{children}</H.Trigger>
      <H.Portal>
        <H.Content
          side={side}
          align={align}
          sideOffset={8}
          collisionPadding={12}
          className={cn(
            'z-50 w-72 origin-(--radix-hover-card-content-transform-origin) rounded-lg border border-border bg-raised p-3 text-base shadow-popover',
            'data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in',
            className,
          )}
        >
          {content}
        </H.Content>
      </H.Portal>
    </H.Root>
  );
}

/** Consistent layout inside hover cards: a heading, then label/value rows. */
export function HoverCardHeader({ title, meta, icon: Icon, className }) {
  return (
    <div className={cn('flex items-start gap-2.5', className)}>
      {Icon && (
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-subtle text-fg-secondary">
          <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
        </span>
      )}
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-semibold">{title}</span>
        {meta && <span className="truncate text-sm text-fg-muted">{meta}</span>}
      </div>
    </div>
  );
}

export function HoverCardRows({ rows, className }) {
  return (
    <dl className={cn('mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm', className)}>
      {rows.filter(Boolean).map(([label, value]) => [
        <dt key={`${label}-dt`} className="text-fg-muted">
          {label}
        </dt>,
        <dd key={`${label}-dd`} className="text-right font-medium tabular-nums">
          {value}
        </dd>,
      ])}
    </dl>
  );
}
