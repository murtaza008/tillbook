import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, PackageX, ReceiptText, Undo2 } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { lowStockQuery } from '@/features/stock/api';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { formatRelative } from '@/lib/format';
import { useRealtimeState } from '@/lib/realtime';

function FeedItem({ entry, onNavigate }) {
  const { format } = useMoney();
  const sale = entry.kind === 'sale';
  const Icon = sale ? ReceiptText : Undo2;
  return (
    <li className="animate-rise-in">
      <Link
        to={`/sales/${sale ? entry.id : entry.saleId}`}
        onClick={onNavigate}
        className="flex items-center gap-3 rounded-md px-2 py-2 transition-colors duration-150 hover:bg-hover"
      >
        <span
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-md',
            sale ? 'bg-accent-tint text-accent' : 'bg-warning-tint text-warning',
          )}
        >
          <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">
            {sale ? 'New sale' : 'Return'}{' '}
            <span className="font-mono text-fg-secondary">
              {sale ? entry.invoiceNo : entry.number}
            </span>
          </span>
          <span className="truncate text-sm text-fg-muted">
            {sale
              ? `${entry.itemCount} item${entry.itemCount === 1 ? '' : 's'} · ${entry.cashierName}`
              : `Against ${entry.invoiceNo}`}{' '}
            · {formatRelative(entry.at)}
          </span>
        </span>
        <span className={cn('font-medium tabular-nums', sale ? 'text-fg' : 'text-warning')}>
          {sale ? format(entry.total) : format(-entry.totalRefund)}
        </span>
      </Link>
    </li>
  );
}

function LowStockList({ onNavigate }) {
  const low = useQuery(lowStockQuery);
  if (low.isPending) {
    return (
      <div className="flex flex-col gap-2 p-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-9" />
        ))}
      </div>
    );
  }
  const items = (low.data ?? []).slice(0, 6);
  if (items.length === 0) {
    return (
      <p className="px-2 py-6 text-center text-sm text-fg-muted">
        Everything is above its reorder level.
      </p>
    );
  }
  return (
    <>
      <ul className="flex flex-col">
        {items.map((p, index) => (
          <li key={p.id} className="animate-rise-in" style={{ animationDelay: `${index * 30}ms` }}>
            <div className="flex items-center gap-3 rounded-md px-2 py-2">
              <span
                className={cn(
                  'grid size-8 shrink-0 place-items-center rounded-md',
                  p.stock <= 0 ? 'bg-danger-tint text-danger' : 'bg-warning-tint text-warning',
                )}
              >
                <PackageX size={16} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{p.name}</span>
                <span className="font-mono text-sm text-fg-muted">{p.sku}</span>
              </span>
              <span className="flex flex-col items-end">
                <span
                  className={cn(
                    'text-sm font-medium tabular-nums',
                    p.stock <= 0 ? 'text-danger' : 'text-warning',
                  )}
                >
                  {p.stock <= 0 ? 'Out' : `${p.stock} left`}
                </span>
                <span className="text-xs text-fg-muted tabular-nums">
                  reorder at {p.reorderLevel}
                </span>
              </span>
            </div>
          </li>
        ))}
      </ul>
      <div className="border-t border-border p-1.5">
        <Button variant="ghost" size="sm" className="w-full" asChild>
          <Link to="/stock/low" onClick={onNavigate}>
            See all {low.data.length} to reorder
          </Link>
        </Button>
      </div>
    </>
  );
}

/** Bell in the top bar: live activity since the app opened and, for admins, low stock. */
export function NotificationsMenu({ isAdmin, lowStockCount = 0 }) {
  const { feed } = useRealtimeState();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const unseen = feed.length - Math.min(seen, feed.length);
  const count = unseen + (isAdmin ? lowStockCount : 0);
  const close = () => setOpen(false);

  const onOpenChange = (next) => {
    setOpen(next);
    if (next) setSeen(feed.length);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={count ? `Notifications, ${count} new` : 'Notifications'}
        >
          <Bell strokeWidth={1.75} />
          {count > 0 && (
            <span
              key={count}
              aria-hidden="true"
              className="absolute top-1 right-1 grid h-3.5 min-w-3.5 animate-pop-in place-items-center rounded-full bg-danger px-1 text-[10px] leading-none font-semibold text-on-danger tabular-nums"
            >
              {count > 99 ? '99+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] p-0">
        <Tabs defaultValue="activity">
          <div className="flex items-center justify-between border-b border-border px-3 pt-2.5">
            <span className="pb-2.5 font-semibold">Notifications</span>
            <TabsList className="border-b-0">
              <TabsTrigger value="activity">Activity</TabsTrigger>
              {isAdmin && (
                <TabsTrigger value="stock">
                  Low stock
                  {lowStockCount > 0 && (
                    <span className="ml-1.5 rounded-sm bg-warning-tint px-1 text-xs text-warning tabular-nums">
                      {lowStockCount}
                    </span>
                  )}
                </TabsTrigger>
              )}
            </TabsList>
          </div>
          <TabsContent value="activity" className="max-h-96 scrollbar-thin overflow-y-auto p-1.5">
            {feed.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-fg-muted">
                Sales and returns from every till show up here as they happen.
              </p>
            ) : (
              <ul className="flex flex-col">
                {feed.map((entry) => (
                  <FeedItem key={entry.key} entry={entry} onNavigate={close} />
                ))}
              </ul>
            )}
          </TabsContent>
          {isAdmin && (
            <TabsContent value="stock" className="max-h-96 scrollbar-thin overflow-y-auto p-1.5">
              <LowStockList onNavigate={close} />
            </TabsContent>
          )}
        </Tabs>
      </PopoverContent>
    </Popover>
  );
}
