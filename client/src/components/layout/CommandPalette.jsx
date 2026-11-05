import { Command } from 'cmdk';
import { CornerDownLeft, Search } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import { useNavigate } from 'react-router';
import { navForRole } from '@/app/navigation';
import { Kbd } from '@/components/ui/Kbd';
import { cn } from '@/lib/cn';

const groupHeading =
  '[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-fg-muted';

function Item({ icon: Icon, children, hint, onSelect, value }) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex h-9 cursor-default items-center gap-2.5 rounded-md px-2 text-base text-fg outline-none select-none data-[selected=true]:bg-subtle"
    >
      {Icon && <Icon size={16} strokeWidth={1.75} className="text-fg-muted" aria-hidden="true" />}
      <span className="flex-1 truncate">{children}</span>
      {hint && <span className="text-sm text-fg-muted">{hint}</span>}
    </Command.Item>
  );
}

/**
 * Ctrl+K palette. Pages for now; product, invoice and customer results are added
 * as those modules land.
 */
export function CommandPalette({ open, onOpenChange, role }) {
  const navigate = useNavigate();
  const pages = navForRole(role);

  const go = (to) => {
    onOpenChange(false);
    navigate(to);
  };

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-fg/20 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <D.Content
          aria-describedby={undefined}
          className={cn(
            'fixed top-[12vh] left-1/2 z-50 w-[calc(100vw-32px)] max-w-[600px] -translate-x-1/2 overflow-hidden',
            'rounded-lg border border-border bg-surface shadow-dialog',
            'data-[state=closed]:animate-fade-out data-[state=open]:animate-pop-in',
          )}
        >
          <D.Title className="sr-only">Command palette</D.Title>
          <Command label="Command palette" loop className="flex flex-col">
            <div className="flex items-center gap-2.5 border-b border-border px-3.5">
              <Search size={16} strokeWidth={1.75} className="text-fg-muted" aria-hidden="true" />
              <Command.Input
                autoFocus
                placeholder="Search pages and actions…"
                className="h-12 flex-1 bg-transparent text-md outline-none placeholder:text-fg-faint focus-visible:outline-none"
              />
              <Kbd>Esc</Kbd>
            </div>
            <Command.List
              className={cn(
                'max-h-[min(60vh,420px)] scrollbar-thin overflow-y-auto p-1.5',
                groupHeading,
              )}
            >
              <Command.Empty className="px-3 py-8 text-center text-fg-muted">
                No matches. Try a page name like “Products” or “Sales”.
              </Command.Empty>
              <Command.Group heading="Pages">
                {pages.map((page) => (
                  <Item
                    key={page.to}
                    value={`page ${page.label}`}
                    icon={page.icon}
                    onSelect={() => go(page.to)}
                  >
                    {page.label}
                  </Item>
                ))}
              </Command.Group>
            </Command.List>
            <div className="flex items-center gap-4 border-t border-border bg-bg px-3.5 py-2 text-xs text-fg-muted">
              <span className="flex items-center gap-1.5">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> to move
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>
                  <CornerDownLeft size={11} strokeWidth={2} aria-label="Enter" />
                </Kbd>
                to open
              </span>
            </div>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
