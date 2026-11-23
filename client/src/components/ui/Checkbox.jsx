import { Check } from 'lucide-react';
import { Checkbox as C, Switch as S } from 'radix-ui';
import { cn } from '@/lib/cn';

export function Checkbox({ className, ...props }) {
  return (
    <C.Root
      className={cn(
        'grid size-4 shrink-0 place-items-center rounded-sm border border-border-strong bg-surface',
        'transition-colors duration-150 hover:border-fg-faint',
        'data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=checked]:text-on-accent',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <C.Indicator>
        <Check size={12} strokeWidth={2.5} aria-hidden="true" />
      </C.Indicator>
    </C.Root>
  );
}

export function Switch({ className, ...props }) {
  return (
    <S.Root
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-border-strong',
        'transition-colors duration-150 data-[state=checked]:bg-accent',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <S.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform duration-150 data-[state=checked]:translate-x-[18px]" />
    </S.Root>
  );
}
