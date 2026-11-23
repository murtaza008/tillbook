import { useLayoutEffect, useRef, useState } from 'react';
import { MapPin, PanelLeftClose, PanelLeftOpen, Phone, Store } from 'lucide-react';
import { NavLink, useLocation } from 'react-router';
import { navSectionsForRole } from '@/app/navigation';
import { preloadRoute } from '@/app/preload';
import { LogoMark } from '@/components/brand/Logo';
import { HoverCard, HoverCardHeader, HoverCardRows } from '@/components/ui/HoverCard';
import { Kbd } from '@/components/ui/Kbd';
import { cn } from '@/lib/cn';

/** What hovering a nav item shows: what the page is for, plus live counts where useful. */
function NavPreview({ item, stock }) {
  const Icon = item.icon;
  return (
    <div className="flex flex-col gap-2">
      <HoverCardHeader icon={Icon} title={item.label} />
      <p className="text-sm text-fg-secondary">{item.description}</p>
      {item.badge === 'lowStock' && stock && (
        <div className="flex gap-3 border-t border-border pt-2 text-sm">
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
            <span className="font-medium tabular-nums">{stock.lowStock}</span>
            <span className="text-fg-muted">at or below reorder</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-danger" aria-hidden="true" />
            <span className="font-medium tabular-nums">{stock.outOfStock}</span>
            <span className="text-fg-muted">out</span>
          </span>
        </div>
      )}
      {item.shortcut && (
        <div className="flex items-center gap-1.5 border-t border-border pt-2 text-sm text-fg-muted">
          Shortcut
          {item.shortcut.split(' ').map((key) => (
            <Kbd key={key}>{key}</Kbd>
          ))}
        </div>
      )}
    </div>
  );
}

function NavItem({ item, collapsed, stock, onNavigate, onHover }) {
  const Icon = item.icon;
  const badgeCount = item.badge === 'lowStock' ? (stock?.lowStock ?? 0) : 0;
  return (
    <li
      onPointerEnter={(event) => {
        onHover(event);
        preloadRoute(item.to);
      }}
    >
      <HoverCard
        side="right"
        align="start"
        openDelay={collapsed ? 120 : 650}
        content={<NavPreview item={item} stock={stock} />}
      >
        <NavLink
          to={item.to}
          onClick={onNavigate}
          viewTransition
          onFocus={onHover}
          // A plain string (not NavLink's function form) because Radix Slot merges className
          // as text when the link is a hover-card trigger. NavLink sets aria-current="page".
          className={cn(
            'group relative z-10 flex h-8 items-center gap-2.5 rounded-md px-2 text-base text-fg-secondary',
            'transition-colors duration-200 ease-out hover:text-fg',
            'aria-[current=page]:font-medium aria-[current=page]:text-accent',
            collapsed && 'justify-center px-0',
          )}
        >
          <Icon
            size={18}
            strokeWidth={1.75}
            aria-hidden="true"
            className="shrink-0 transition-transform duration-200 ease-out group-hover:scale-110"
          />
          {collapsed ? (
            <span className="sr-only">{item.label}</span>
          ) : (
            <span className="truncate">{item.label}</span>
          )}
          {badgeCount > 0 &&
            (collapsed ? (
              <span
                className="absolute top-1 right-1.5 size-1.5 animate-pulse-dot rounded-full bg-warning text-warning"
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
      </HoverCard>
    </li>
  );
}

/** Position of an element inside the nav, for the sliding highlights. */
const boxOf = (el) => (el ? { top: el.offsetTop, height: el.offsetHeight } : null);

function ShopPreview({ shop }) {
  return (
    <div className="flex flex-col">
      <HoverCardHeader icon={Store} title={shop.shopName || 'Your shop'} meta="Shown on receipts" />
      {(shop.address || shop.phone) && (
        <div className="mt-3 flex flex-col gap-1.5 text-sm text-fg-secondary">
          {shop.address && (
            <span className="flex gap-2">
              <MapPin size={14} strokeWidth={1.75} className="mt-0.5 shrink-0 text-fg-muted" />
              <span className="whitespace-pre-line">{shop.address}</span>
            </span>
          )}
          {shop.phone && (
            <span className="flex items-center gap-2">
              <Phone size={14} strokeWidth={1.75} className="shrink-0 text-fg-muted" />
              {shop.phone}
            </span>
          )}
        </div>
      )}
      <HoverCardRows
        className="border-t border-border pt-2.5"
        rows={[
          ['Currency', shop.currency],
          ['Tax', shop.taxRate ? `${shop.taxRate}%` : 'None'],
          ['Default reorder level', shop.defaultReorderLevel],
        ]}
      />
    </div>
  );
}

export function Sidebar({ role, shop, collapsed, onToggle, stock, onNavigate, className }) {
  const sections = navSectionsForRole(role);
  const navRef = useRef(null);
  const { pathname } = useLocation();
  const [active, setActive] = useState(null);
  const [hover, setHover] = useState(null);

  // The active highlight slides to the current page; re-measure when the layout changes.
  useLayoutEffect(() => {
    const measure = () => setActive(boxOf(navRef.current?.querySelector('a[aria-current="page"]')));
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [pathname, collapsed]);

  const followHover = (event) =>
    setHover(boxOf(event.currentTarget.querySelector?.('a') ?? event.currentTarget));

  return (
    <aside
      className={cn(
        'flex h-full flex-col border-r border-border bg-bg transition-[width] duration-300 ease-out-expo',
        collapsed ? 'w-15' : 'w-60',
        className,
      )}
    >
      <div
        className={cn('flex h-14 shrink-0 items-center px-3', collapsed && 'justify-center px-0')}
      >
        <HoverCard
          side={collapsed ? 'right' : 'bottom'}
          content={shop && <ShopPreview shop={shop} />}
          openDelay={400}
        >
          <div
            className={cn(
              'flex min-w-0 items-center gap-2.5 rounded-md p-1 transition-colors duration-200 hover:bg-hover',
              !collapsed && 'pr-2',
            )}
            tabIndex={-1}
          >
            <LogoMark size={30} />
            {!collapsed && (
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="text-md font-semibold tracking-tight">Tillbook</span>
                {shop?.shopName && (
                  <span className="truncate text-xs text-fg-muted">{shop.shopName}</span>
                )}
              </div>
            )}
          </div>
        </HoverCard>
      </div>

      <nav
        ref={navRef}
        aria-label="Main"
        onPointerLeave={() => setHover(null)}
        className="relative flex-1 scrollbar-thin overflow-x-hidden overflow-y-auto px-2 pt-1 pb-3"
      >
        {/* The hover highlight follows the pointer; the active one marks the current page. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 top-0 rounded-md bg-hover transition-[transform,height,opacity] duration-300 ease-out-expo"
          style={{
            transform: `translateY(${hover?.top ?? active?.top ?? 0}px)`,
            height: hover?.height ?? 32,
            opacity: hover && hover.top !== active?.top ? 1 : 0,
          }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 top-0 rounded-md bg-accent-tint transition-[transform,height,opacity] duration-[420ms] ease-out-expo"
          style={{
            transform: `translateY(${active?.top ?? 0}px)`,
            height: active?.height ?? 32,
            opacity: active ? 1 : 0,
          }}
        >
          <span className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-accent" />
        </span>

        {sections.map((section, index) => (
          <div key={section.id ?? 'top'} className={cn(index > 0 && 'mt-4')}>
            {section.label &&
              (collapsed ? (
                <div className="mx-2 mb-2 h-px bg-border" aria-hidden="true" />
              ) : (
                <div className="mb-1 px-2 text-xs font-medium text-fg-muted">{section.label}</div>
              ))}
            <ul className="flex flex-col gap-0.5" aria-label={section.label ?? undefined}>
              {section.items.map((item) => (
                <NavItem
                  key={item.to}
                  item={item}
                  collapsed={collapsed}
                  stock={stock}
                  onNavigate={onNavigate}
                  onHover={followHover}
                />
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {onToggle && (
        <div className={cn('border-t border-border p-2', collapsed && 'flex justify-center')}>
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'flex h-8 items-center gap-2.5 rounded-md px-2 text-sm text-fg-muted transition-colors duration-200 hover:bg-hover hover:text-fg',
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
