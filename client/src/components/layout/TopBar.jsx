import { Menu, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/Kbd';
import { modKeyLabel } from '@/hooks/useHotkey';
import { UserMenu } from './UserMenu';

export function TopBar({ user, onOpenPalette, onOpenMenu, onSignOut, onChangePassword }) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-surface px-3 md:px-4">
      {onOpenMenu && (
        <Button variant="ghost" size="icon" onClick={onOpenMenu} aria-label="Open navigation">
          <Menu strokeWidth={1.75} />
        </Button>
      )}

      <button
        type="button"
        onClick={onOpenPalette}
        className="flex h-8 w-full max-w-105 items-center gap-2 rounded-md border border-border bg-bg px-2.5 text-left text-base text-fg-muted transition-colors duration-150 hover:border-border-strong hover:bg-surface"
      >
        <Search
          size={16}
          strokeWidth={1.75}
          className="shrink-0 text-fg-muted"
          aria-hidden="true"
        />
        <span className="flex-1 truncate">Search or jump to…</span>
        <span className="hidden items-center gap-1 sm:flex" aria-hidden="true">
          <Kbd>{modKeyLabel}</Kbd>
          <Kbd>K</Kbd>
        </span>
        <span className="sr-only">Open command palette ({modKeyLabel}+K)</span>
      </button>

      <div className="ml-auto flex items-center gap-2">
        <UserMenu user={user} onSignOut={onSignOut} onChangePassword={onChangePassword} />
      </div>
    </header>
  );
}
