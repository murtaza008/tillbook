import { X } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { DialogOverlay } from './Dialog';

export const Drawer = D.Root;
export const DrawerTrigger = D.Trigger;
export const DrawerClose = D.Close;

const widths = { sm: 'max-w-[400px]', md: 'max-w-[520px]', lg: 'max-w-[680px]' };

/** Right-hand side panel used for detail views (row click → drawer). */
export function DrawerContent({
  className,
  title,
  description,
  actions,
  size = 'md',
  children,
  ...props
}) {
  return (
    <D.Portal>
      <DialogOverlay className="bg-overlay" />
      <D.Content
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-border bg-surface shadow-dialog',
          'data-[state=closed]:animate-drawer-out data-[state=open]:animate-drawer-in',
          widths[size],
          className,
        )}
        {...props}
      >
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <D.Title className="truncate text-md font-semibold">{title}</D.Title>
            {description ? (
              <D.Description className="text-sm text-fg-muted">{description}</D.Description>
            ) : (
              <D.Description className="sr-only">Details for {title}</D.Description>
            )}
          </div>
          <div className="-mr-1.5 flex items-center gap-1">
            {actions}
            <D.Close asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close panel">
                <X strokeWidth={1.75} />
              </Button>
            </D.Close>
          </div>
        </header>
        <div className="min-h-0 flex-1 scrollbar-thin overflow-y-auto">{children}</div>
      </D.Content>
    </D.Portal>
  );
}

export function DrawerSection({ title, className, children }) {
  return (
    <section className={cn('border-b border-border px-5 py-4 last:border-b-0', className)}>
      {title && (
        <h3 className="mb-3 text-sm font-medium tracking-wide text-fg-muted uppercase">{title}</h3>
      )}
      {children}
    </section>
  );
}
