import { X } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import { cn } from '@/lib/cn';
import { Button } from './Button';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogOverlay({ className, ...props }) {
  return (
    <D.Overlay
      className={cn(
        'fixed inset-0 z-50 bg-overlay',
        'data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in',
        className,
      )}
      {...props}
    />
  );
}

const sizes = { sm: 'max-w-[400px]', md: 'max-w-[520px]', lg: 'max-w-[720px]' };

/**
 * Centered dialog. `title` is required for screen readers; pass `hideTitle` to keep it
 * visually hidden when the content carries its own heading.
 */
export function DialogContent({
  className,
  children,
  title,
  description,
  size = 'md',
  showClose = true,
  ...props
}) {
  return (
    <D.Portal>
      <DialogOverlay />
      <D.Content
        className={cn(
          'fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 flex-col',
          'rounded-lg border border-border bg-surface shadow-dialog',
          'data-[state=closed]:animate-dialog-out data-[state=open]:animate-dialog-in',
          sizes[size],
          className,
        )}
        aria-describedby={description ? undefined : undefined}
        {...props}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-3">
          <div className="flex min-w-0 flex-col gap-1">
            <D.Title className="text-md font-semibold">{title}</D.Title>
            {description ? (
              <D.Description className="text-fg-secondary">{description}</D.Description>
            ) : null}
          </div>
          {showClose && (
            <D.Close asChild>
              <Button variant="ghost" size="icon-sm" className="-mr-1.5" aria-label="Close">
                <X strokeWidth={1.75} />
              </Button>
            </D.Close>
          )}
        </div>
        {children}
      </D.Content>
    </D.Portal>
  );
}

export function DialogBody({ className, ...props }) {
  return <div className={cn('min-h-0 flex-1 overflow-y-auto px-5 pb-4', className)} {...props} />;
}

export function DialogFooter({ className, ...props }) {
  return (
    <div
      className={cn(
        'flex items-center justify-end gap-2 rounded-b-lg border-t border-border bg-bg px-5 py-3',
        className,
      )}
      {...props}
    />
  );
}
