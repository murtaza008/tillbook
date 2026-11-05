import { ChevronDown, KeyRound, LogOut } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';

function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export function UserMenu({ user, onSignOut, onChangePassword }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Account menu for ${user.name}, ${user.role === 'admin' ? 'Admin' : 'Staff'}`}
          className="flex h-8 items-center gap-2 rounded-md pr-1.5 pl-1 text-base transition-colors duration-150 hover:bg-hover data-[state=open]:bg-hover"
        >
          <span
            aria-hidden="true"
            className="grid size-6 place-items-center rounded-full bg-fg text-xs font-medium text-white"
          >
            {initials(user.name)}
          </span>
          <span className="hidden max-w-32 truncate font-medium sm:inline">{user.name}</span>
          <Badge
            tone={user.role === 'admin' ? 'accent' : 'neutral'}
            className="hidden sm:inline-flex"
          >
            {user.role === 'admin' ? 'Admin' : 'Staff'}
          </Badge>
          <ChevronDown size={14} strokeWidth={1.75} className="text-fg-muted" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="font-medium text-fg">{user.name}</span>
          <span className="truncate">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onChangePassword}>
          <KeyRound strokeWidth={1.75} />
          Change password
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onSignOut}>
          <LogOut strokeWidth={1.75} />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
