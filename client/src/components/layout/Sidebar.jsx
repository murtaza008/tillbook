import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { NavLink } from 'react-router';
import { navForRole } from '@/app/navigation';
import { Tooltip } from '@/components/ui/Tooltip';
import { cn } from '@/lib/cn';

function NavItem({ item, collapsed, badgeCount, onNavigate }) {
  const Icon = item.icon;
  const link = (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      // A plain string (not NavLink's function form) because Radix Slot merges className
      // as text when the link is a tooltip trigger. NavLink sets aria-current="page".
      className={cn(
        'group relative flex h-8 items-center gap-2.5 rounded-md px-2 text-base text-fg-secondary',
        'transition-colors duration-150 ease-out hover:bg-hover hover:text-fg',
        'aria-[current=page]:bg-accent-tint aria-[current=page]:font-medium aria-[current=page]:text-accent',
        collapsed && 'justify-center px-0',
      )}
    >
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
      {collapsed ? (
        <span className="sr-only">{item.label}</span>
      ) : (
        <span className="truncate">{item.label}</span>
      )}
      {badgeCount > 0 &&
        (collapsed ? (
          <span
            className="absolute top-1 right-1.5 size-1.5 rounded-full bg-warning"
            aria-label={`${badgeCount} low stock`}
          />
        ) : (
          <span
            className="ml-auto rounded-sm bg-warning-tint px-1.5 text-xs leading-5 font-medium text-warning tabular-nums"
            aria-label={`${badgeCount} products low on stock`}
          >
            {badgeCount}
          </span>
        ))}
    </NavLink>
  );

  return (
    <li>
      {collapsed ? (
        <Tooltip content={item.label} side="right">
          {link}
        </Tooltip>
      ) : (
        link
      )}
    </li>
  );
}

export function Sidebar({
  role,
  shopName,
  collapsed,
  onToggle,
  badges = {},
  onNavigate,
  className,
}) {
  const items = navForRole(role);

  return (
    <aside
      className={cn(
        'flex h-full flex-col border-r border-border bg-bg transition-[width] duration-150 ease-out',
        collapsed ? 'w-14' : 'w-56',
        className,
      )}
    >
      <div
        className={cn(
          'flex h-12 shrink-0 items-center gap-2 px-4',
          collapsed && 'justify-center px-0',
        )}
      >
        {collapsed ? (
          <span className="grid size-7 place-items-center rounded-md bg-accent text-sm font-semibold text-white">
            T
          </span>
        ) : (
          <div className="flex min-w-0 flex-col leading-tight">
            <span className="text-md font-semibold tracking-tight">Tillbook</span>
            {shopName && <span className="truncate text-xs text-fg-muted">{shopName}</span>}
          </div>
        )}
      </div>

      <nav aria-label="Main" className="flex-1 scrollbar-thin overflow-y-auto px-2 py-2">
        <ul className="flex flex-col gap-0.5">
          {items.map((item) => (
            <NavItem
              key={item.to}
              item={item}
              collapsed={collapsed}
              badgeCount={item.badge ? badges[item.badge] : 0}
              onNavigate={onNavigate}
            />
          ))}
        </ul>
      </nav>

      {onToggle && (
        <div className={cn('border-t border-border p-2', collapsed && 'flex justify-center')}>
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'flex h-8 items-center gap-2.5 rounded-md px-2 text-sm text-fg-muted transition-colors duration-150 hover:bg-hover hover:text-fg',
              collapsed ? 'w-8 justify-center px-0' : 'w-full',
            )}
          >
            {collapsed ? (
              <PanelLeftOpen size={18} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <>
                <PanelLeftClose size={18} strokeWidth={1.75} aria-hidden="true" />
                Collapse
              </>
            )}
          </button>
        </div>
      )}
    </aside>
  );
}
