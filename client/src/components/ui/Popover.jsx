import { Popover as P } from 'radix-ui';
import { cn } from '@/lib/cn';
import { popoverSurface } from './DropdownMenu';

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export const PopoverAnchor = P.Anchor;
export const PopoverClose = P.Close;

export function PopoverContent({ className, sideOffset = 6, align = 'start', ...props }) {
  return (
    <P.Portal>
      <P.Content
        sideOffset={sideOffset}
        align={align}
        className={cn(popoverSurface, 'w-72 p-3', className)}
        {...props}
      />
    </P.Portal>
  );
}
