import { clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Teach tailwind-merge our custom scales so `text-md` (size) and `text-fg` (colour) don't collide.
const twMerge = extendTailwindMerge({
  override: {
    theme: {
      text: ['xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl'],
      radius: ['sm', 'md', 'lg'],
      shadow: ['popover', 'dialog'],
      color: [
        'transparent',
        'current',
        'white',
        'black',
        'bg',
        'surface',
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
        'warning',
        'warning-tint',
        'danger',
        'danger-hover',
        'danger-tint',
      ],
    },
  },
});

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
