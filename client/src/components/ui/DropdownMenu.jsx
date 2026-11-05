import { Check } from 'lucide-react';
import { DropdownMenu as M } from 'radix-ui';
import { cn } from '@/lib/cn';

export const DropdownMenu = M.Root;
export const DropdownMenuTrigger = M.Trigger;
export const DropdownMenuGroup = M.Group;
export const DropdownMenuRadioGroup = M.RadioGroup;

export const popoverSurface =
  'z-50 rounded-lg border border-border bg-surface shadow-popover data-[state=open]:animate-pop-in data-[state=closed]:animate-fade-out';

export function DropdownMenuContent({ className, sideOffset = 6, align = 'end', ...props }) {
  return (
    <M.Portal>
      <M.Content
        sideOffset={sideOffset}
        align={align}
        className={cn(popoverSurface, 'min-w-44 p-1', className)}
        {...props}
      />
    </M.Portal>
  );
}

const itemBase =
  'relative flex h-8 cursor-default items-center gap-2 rounded-md px-2 text-base text-fg outline-none select-none data-[disabled]:opacity-50 data-[highlighted]:bg-subtle [&_svg]:size-4 [&_svg]:text-fg-muted';

export function DropdownMenuItem({ className, tone, ...props }) {
  return (
    <M.Item
      className={cn(
        itemBase,
        tone === 'danger' && 'text-danger data-[highlighted]:bg-danger-tint [&_svg]:text-danger',
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuRadioItem({ className, children, ...props }) {
  return (
    <M.RadioItem className={cn(itemBase, 'pr-8', className)} {...props}>
      {children}
      <M.ItemIndicator className="absolute right-2">
        <Check strokeWidth={1.75} />
      </M.ItemIndicator>
    </M.RadioItem>
  );
}

export function DropdownMenuLabel({ className, ...props }) {
  return <M.Label className={cn('px-2 py-1.5 text-sm text-fg-muted', className)} {...props} />;
}

export function DropdownMenuSeparator({ className, ...props }) {
  return <M.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />;
}
