import { Radio } from 'lucide-react';
import { HoverCard, HoverCardHeader, HoverCardRows } from '@/components/ui/HoverCard';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { formatRelative } from '@/lib/format';
import { useRealtimeState } from '@/lib/realtime';

const LABEL = { live: 'Live', connecting: 'Connecting', offline: 'Offline' };
const TRANSPORT = { socket: 'Instant (WebSocket)', poll: 'Every 4 seconds' };

/** "Live" pill: whether this screen gets other tills' sales as they happen. */
export function LiveStatus({ className }) {
  const { status, transport, lastSale } = useRealtimeState();
  const { format } = useMoney();
  const live = status === 'live';

  return (
    <HoverCard
      align="end"
      content={
        <div className="flex flex-col gap-2">
          <HoverCardHeader
            icon={Radio}
            title={live ? 'Live updates are on' : 'Live updates are paused'}
            meta={live ? 'Sales from every till appear here' : 'Trying to reconnect'}
          />
          <HoverCardRows
            rows={[
              transport && ['Updates', TRANSPORT[transport]],
              [
                'Last sale seen',
                lastSale ? `${lastSale.invoiceNo}, ${format(lastSale.total)}` : 'None yet',
              ],
              lastSale && ['When', formatRelative(lastSale.createdAt)],
            ]}
          />
        </div>
      }
    >
      <span
        tabIndex={0}
        role="status"
        className={cn(
          'hidden h-7 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-sm font-medium text-fg-secondary sm:inline-flex',
          className,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'size-1.5 rounded-full',
            live && 'animate-pulse-dot bg-accent text-accent',
            status === 'connecting' && 'bg-warning',
            status === 'offline' && 'bg-fg-faint',
          )}
        />
        {LABEL[status]}
      </span>
    </HoverCard>
  );
}
