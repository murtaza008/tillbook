import { cva } from 'class-variance-authority';
import { cn } from '@/lib/cn';

export const badgeVariants = cva(
  'inline-flex h-5 shrink-0 items-center gap-1 rounded-sm px-1.5 text-xs font-medium whitespace-nowrap [&_svg]:size-3',
  {
    variants: {
      tone: {
        neutral: 'bg-subtle text-fg-secondary ring-1 ring-border ring-inset',
        accent: 'bg-accent-tint text-accent',
        warning: 'bg-warning-tint text-warning',
        danger: 'bg-danger-tint text-danger',
        outline: 'text-fg-secondary ring-1 ring-border-strong ring-inset',
        solid: 'bg-inverse text-on-inverse',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export function Badge({ className, tone, dot = false, children, ...props }) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
