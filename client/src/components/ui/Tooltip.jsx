import { Tooltip as T } from 'radix-ui';
import { cn } from '@/lib/cn';

export const TooltipProvider = T.Provider;

export function Tooltip({ content, side = 'top', align = 'center', children, disabled }) {
  if (disabled || !content) return children;
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          align={align}
          sideOffset={6}
          className={cn(
            'z-50 flex items-center gap-2 rounded-md bg-inverse px-2 py-1 text-sm text-on-inverse',
            'data-[state=closed]:animate-fade-out data-[state=delayed-open]:animate-fade-in data-[state=instant-open]:animate-fade-in',
          )}
        >
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
