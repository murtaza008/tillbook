import { Toaster as SonnerToaster, toast } from 'sonner';

export { toast };

/**
 * Sonner with its default look switched off; every part is styled with our tokens.
 * Usage: toast.success('Product saved'), toast('Product deleted', { action: { label: 'Undo', onClick } })
 */
export function Toaster({ position = 'bottom-right' }) {
  return (
    <SonnerToaster
      position={position}
      gap={8}
      visibleToasts={4}
      duration={5000}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'group pointer-events-auto flex w-[356px] items-start gap-2.5 rounded-lg border border-border bg-surface px-3.5 py-3 text-base text-fg shadow-popover',
          title: 'font-medium',
          description: 'mt-0.5 text-sm text-fg-secondary',
          content: 'flex min-w-0 flex-1 flex-col',
          icon: 'mt-0.5 flex size-4 shrink-0 items-center justify-center [&_svg]:size-4',
          success: '[&_[data-icon]]:text-accent',
          error: '[&_[data-icon]]:text-danger',
          warning: '[&_[data-icon]]:text-warning',
          info: '[&_[data-icon]]:text-fg-muted',
          actionButton:
            'ml-2 h-7 shrink-0 rounded-md border border-border-strong bg-surface px-2.5 text-sm font-medium text-fg hover:bg-subtle',
          cancelButton:
            'ml-2 h-7 shrink-0 rounded-md px-2.5 text-sm text-fg-secondary hover:bg-subtle',
          closeButton: 'text-fg-muted',
        },
      }}
    />
  );
}
