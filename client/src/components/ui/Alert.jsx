import { CircleAlert, Info, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/cn';

const tones = {
  danger: { box: 'border-danger/25 bg-danger-tint text-danger', icon: CircleAlert },
  warning: { box: 'border-warning/25 bg-warning-tint text-warning', icon: TriangleAlert },
  neutral: { box: 'border-border bg-subtle text-fg-secondary', icon: Info },
};

/** Inline message inside a form or panel. Use toasts for transient feedback instead. */
export function Alert({ tone = 'danger', title, children, className }) {
  const { box, icon: Icon } = tones[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex gap-2.5 rounded-md border px-3 py-2.5 text-base', box, className)}
    >
      <Icon size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-0.5">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn(title && 'text-fg-secondary')}>{children}</div>}
      </div>
    </div>
  );
}
