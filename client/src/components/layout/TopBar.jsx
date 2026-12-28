import { Menu, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/Kbd';
import { modKeyLabel } from '@/hooks/useHotkey';
import { LiveStatus } from './LiveStatus';
import { NotificationsMenu } from './NotificationsMenu';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

export function TopBar({
  user,
  lowStockCount,
  onOpenPalette,
  onOpenMenu,
  onSignOut,
  onChangePassword,
}) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-3 md:px-5">
      {onOpenMenu && (
        <Button variant="ghost" size="icon" onClick={onOpenMenu} aria-label="Open navigation">
          <Menu strokeWidth={1.75} />
        </Button>
      )}

      <button
        type="button"
        onClick={onOpenPalette}
        className="group flex h-9 w-full max-w-110 min-w-0 items-center gap-2.5 rounded-lg border border-border bg-bg px-3 text-left text-base text-fg-muted transition-[border-color,background-color,box-shadow] duration-200 hover:border-border-strong hover:bg-surface hover:shadow-card"
      >
        <Search
          size={16}
          strokeWidth={1.75}
          className="shrink-0 text-fg-muted transition-transform duration-200 group-hover:scale-110"
          aria-hidden="true"
        />
        <span className="flex-1 truncate">Search products, invoices, pages…</span>
        <span className="hidden items-center gap-1 sm:flex" aria-hidden="true">
          <Kbd>{modKeyLabel}</Kbd>
          <Kbd>K</Kbd>
        </span>
        <span className="sr-only">Open command palette ({modKeyLabel}+K)</span>
      </button>

      <div className="ml-auto flex items-center gap-1.5">
        <LiveStatus className="mr-1.5" />
        <NotificationsMenu isAdmin={user.role === 'admin'} lowStockCount={lowStockCount} />
        <ThemeToggle />
        <span className="mx-1.5 hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
        <UserMenu user={user} onSignOut={onSignOut} onChangePassword={onChangePassword} />
      </div>
    </header>
  );
}
