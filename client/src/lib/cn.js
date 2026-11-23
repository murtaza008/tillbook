import { clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Teach tailwind-merge our custom scales so `text-md` (size) and `text-fg` (colour) don't
// collide, and so a later `bg-on-accent/10` replaces an earlier `bg-surface`.
// Keep in step with the tokens in styles/index.css.
const twMerge = extendTailwindMerge({
  override: {
    theme: {
      text: ['xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl'],
      radius: ['sm', 'md', 'lg', 'xl'],
      shadow: ['card', 'lift', 'popover', 'dialog'],
      color: [
        'transparent',
        'current',
        'white',
        'black',
        'bg',
        'surface',
        'raised',
        'subtle',
        'hover',
        'border',
        'border-strong',
        'fg',
        'fg-secondary',
        'fg-muted',
        'fg-faint',
        'accent',
        'accent-hover',
        'accent-tint',
        'on-accent',
        'warning',
        'warning-tint',
        'danger',
        'danger-hover',
        'danger-tint',
        'on-danger',
        'info',
        'info-tint',
        'inverse',
        'on-inverse',
        'overlay',
        'chart-bar',
        'chart-bar-active',
        'chart-line',
        'chart-3',
        'chart-4',
      ],
    },
  },
});

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
