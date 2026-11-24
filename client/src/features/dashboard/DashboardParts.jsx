import { lazy, Suspense } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CreditCard,
  Landmark,
  Minus,
  Package,
  ReceiptText,
  Tags,
} from 'lucide-react';
import { Link } from 'react-router';
import { PAYMENT_METHOD_LABELS, SALE_STATUS_LABELS } from '@tillbook/shared/constants';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Card, CardHeader } from '@/components/ui/Card';
import { HoverCard, HoverCardHeader, HoverCardRows } from '@/components/ui/HoverCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { Sparkline } from '@/components/ui/Sparkline';
import { paceSeries } from '@/features/reports/chart-utils';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { parseDay } from '@/lib/dates';
import { formatDate, formatPercent, formatRelative } from '@/lib/format';

const PaceChart = lazy(() => import('@/features/reports/PaceChart'));

/** Change against last week, as a percentage, or null when there's nothing to compare. */
function change(value, previous) {
  if (!previous) return null;
  return ((value - previous) / Math.abs(previous)) * 100;
}

/** Bars grow in one after another. */
const grow = (index, axis = 'x') => ({
  className:
    axis === 'x'
      ? 'origin-left animate-[bar-grow_900ms_var(--ease-out-expo)_both]'
      : 'origin-bottom animate-[bar-rise_900ms_var(--ease-out-expo)_both]',
  style: { animationDelay: `${150 + index * 60}ms` },
});

function DeltaPill({ pct }) {
  const up = pct !== null && pct > 0.05;
  const down = pct !== null && pct < -0.05;
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-0.5 rounded-sm px-1.5 text-xs font-medium tabular-nums',
        up && 'bg-accent-tint text-accent',
        down && 'bg-danger-tint text-danger',
        !up && !down && 'bg-subtle text-fg-secondary',
      )}
    >
      <Icon size={12} strokeWidth={2.25} aria-hidden="true" />
      {pct === null ? 'New' : `${up ? '+' : ''}${formatPercent(pct)}`}
    </span>
  );
}

/**
 * A headline number for today: counts up, shows the change against the same time last
 * week and a 14-day trend; hovering explains what went into it.
 */
export function KpiCard({
  label,
  icon: Icon,
  value,
  previous,
  format,
  weekday,
  trend,
  details,
  index = 0,
}) {
  const pct = change(value, previous);
  const down = pct !== null && pct < -0.05;
  return (
    <HoverCard
      side="bottom"
      align="start"
      openDelay={250}
      className="w-80"
      content={
        <div className="flex flex-col">
          <HoverCardHeader
            icon={Icon}
            title={label}
            meta={`Today so far, against last ${weekday}`}
          />
          <HoverCardRows rows={details} />
        </div>
      }
    >
      {/* Direct child of the <dl>, holding its <dt> and <dd>s, so it is also the one that animates. */}
      <div
        style={{ animationDelay: `${index * 70}ms` }}
        className="group relative flex animate-rise-in flex-col gap-2 rounded-lg border border-border bg-surface p-4 shadow-card transition-[border-color,box-shadow,translate] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-border-strong hover:shadow-lift"
      >
        <dt className="flex items-center gap-2 pr-20 text-sm text-fg-muted">
          <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
          {label}
        </dt>
        <dd className="absolute top-4 right-4">
          <DeltaPill pct={pct} />
        </dd>
        <dd className="text-2xl leading-none font-semibold tracking-tight">
          <AnimatedNumber value={value} format={format} />
        </dd>
        <dd className="text-sm text-fg-muted">
          {previous ? (
            <>
              <span className="tabular-nums">{format(previous)}</span> by now last {weekday}
            </>
          ) : (
            `None by now last ${weekday}`
          )}
        </dd>
        <Sparkline values={trend} tone={down ? 'danger' : 'accent'} className="mt-1" />
      </div>
    </HoverCard>
  );
}

/** Today's running total against the same weekday last week. */
export function PaceCard({ pace, weekday }) {
  const { format } = useMoney();
  const points = paceSeries(pace.today, pace.lastWeek);
  const now = points.filter((p) => p.today !== null).at(-1);
  const sameTime = now ? Math.round(now.lastWeek * 100) : 0;
  const soFar = now ? Math.round(now.today * 100) : 0;
  const pct = change(soFar, sameTime);
  const lastWeekTotal = Math.round((points.at(-1)?.lastWeek ?? 0) * 100);

  return (
    <Card className="flex flex-col">
      <CardHeader title="Today so far" description={`Running total against last ${weekday}`} />
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-xl font-semibold">
            <AnimatedNumber value={soFar} format={format} />
          </span>
          {pct !== null && (
            <span className={cn('text-sm', pct >= 0 ? 'text-accent' : 'text-danger')}>
              {pct >= 0 ? 'Ahead' : 'Behind'} by {formatPercent(Math.abs(pct))} at this hour
            </span>
          )}
        </div>
        <Suspense fallback={<Skeleton className="h-[210px] rounded-md" />}>
          <PaceChart points={points} weekday={weekday} />
        </Suspense>
        <p className="text-sm text-fg-muted">
          Last {weekday} finished at{' '}
          <span className="font-medium text-fg-secondary tabular-nums">
            {format(lastWeekTotal)}
          </span>
          .
        </p>
      </div>
    </Card>
  );
}

const PAYMENT_ICONS = { cash: Banknote, card: CreditCard, bank_transfer: Landmark };

/** Payment methods by takings: one hue, labels and values in text, never colour alone. */
export function PaymentSplit({ payments }) {
  const { format } = useMoney();
  const total = payments.reduce((sum, p) => sum + p.total, 0);
  const count = payments.reduce((sum, p) => sum + p.sales, 0);
  return (
    <Card>
      <CardHeader title="Payment methods" description="Last 30 days" />
      <ul className="flex flex-col gap-4 p-4">
        {payments.map((p, index) => {
          const share = total ? (p.total / total) * 100 : 0;
          const label = PAYMENT_METHOD_LABELS[p.method];
          return (
            <HoverCard
              key={p.method}
              side="left"
              content={
                <div className="flex flex-col">
                  <HoverCardHeader
                    icon={PAYMENT_ICONS[p.method]}
                    title={label}
                    meta="Last 30 days"
                  />
                  <HoverCardRows
                    rows={[
                      ['Takings', format(p.total)],
                      ['Sales', p.sales.toLocaleString('en-US')],
                      ['Average sale', format(p.sales ? Math.round(p.total / p.sales) : 0)],
                      ['Share of takings', formatPercent(share)],
                      ['Share of sales', formatPercent(count ? (p.sales / count) * 100 : 0)],
                    ]}
                  />
                </div>
              }
            >
              <li className="-mx-2 flex flex-col gap-1.5 rounded-md px-2 py-1 transition-colors duration-200 hover:bg-hover">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{label}</span>
                  <span className="tabular-nums">
                    {format(p.total)}
                    <span className="ml-2 text-sm text-fg-muted">{formatPercent(share)}</span>
                  </span>
                </div>
                <div
                  className="h-2 overflow-hidden rounded-sm bg-subtle"
                  role="img"
                  aria-label={`${label}: ${formatPercent(share)} of takings, ${p.sales} sales`}
                >
                  <div
                    className={cn('h-full rounded-sm bg-chart-bar', grow(index).className)}
                    style={{ ...grow(index).style, width: `${share}%` }}
                  />
                </div>
                <span className="text-xs text-fg-muted">
                  {p.sales} {p.sales === 1 ? 'sale' : 'sales'}
                </span>
              </li>
            </HoverCard>
          );
        })}
      </ul>
    </Card>
  );
}

function ProductPreview({ item, rank, metric }) {
  const { format } = useMoney();
  return (
    <div className="flex flex-col">
      <HoverCardHeader
        icon={Package}
        title={item.name}
        meta={`${item.sku} · #${rank} by ${metric === 'quantity' ? 'units' : 'profit'}`}
      />
      <HoverCardRows
        rows={[
          ['Units sold', item.quantity.toLocaleString('en-US')],
          ['Net sales', format(item.netSales)],
          ['Profit', format(item.profit)],
          ['Margin', formatPercent(item.netSales ? (item.profit / item.netSales) * 100 : 0)],
        ]}
      />
      <p className="mt-2 border-t border-border pt-2 text-xs text-fg-muted">
        Last 30 days, after returns. Click to open the product.
      </p>
    </div>
  );
}

/** Ranked list with an inline bar scaled to the top item. */
export function RankedProducts({ items, metric, emptyText }) {
  const { format } = useMoney();
  if (items.length === 0) return <p className="px-4 py-6 text-center text-fg-muted">{emptyText}</p>;
  const max = Math.max(...items.map((i) => i[metric]));
  return (
    <ol className="flex flex-col">
      {items.map((item, index) => (
        <li
          key={item.product}
          className="grid grid-cols-[1.25rem_1fr_auto] items-center gap-x-3 px-4 py-2 transition-colors duration-200 hover:bg-hover"
        >
          <span className="text-sm text-fg-muted tabular-nums">{index + 1}</span>
          <div className="flex min-w-0 flex-col gap-1">
            <HoverCard
              side="right"
              content={<ProductPreview item={item} rank={index + 1} metric={metric} />}
            >
              <Link
                to={`/products?product=${item.product}`}
                className="w-fit max-w-full truncate hover:underline"
              >
                {item.name}
              </Link>
            </HoverCard>
            <div className="h-1.5 overflow-hidden rounded-sm bg-subtle" aria-hidden="true">
              <div
                className={cn('h-full rounded-sm bg-chart-bar', grow(index).className)}
                style={{ ...grow(index).style, width: `${max ? (item[metric] / max) * 100 : 0}%` }}
              />
            </div>
          </div>
          <span className="text-right tabular-nums">
            {metric === 'quantity' ? (
              <>
                {item.quantity}
                <span className="ml-1 text-sm text-fg-muted">sold</span>
              </>
            ) : (
              format(item.profit)
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Net sales by category over 30 days, with each one's profit on hover. */
export function CategoryCard({ categories }) {
  const { format } = useMoney();
  const total = categories.reduce((sum, c) => sum + c.netSales, 0);
  const shown = categories.slice(0, 7);
  return (
    <Card>
      <CardHeader title="Sales by category" description="Last 30 days, after returns" />
      {shown.length === 0 ? (
        <p className="px-4 py-6 text-center text-fg-muted">No sales in the last 30 days.</p>
      ) : (
        <ul className="flex flex-col gap-1 p-2">
          {shown.map((c, index) => {
            const share = total ? (c.netSales / total) * 100 : 0;
            return (
              <HoverCard
                key={c.name}
                side="right"
                content={
                  <div className="flex flex-col">
                    <HoverCardHeader icon={Tags} title={c.name} meta="Last 30 days" />
                    <HoverCardRows
                      rows={[
                        ['Net sales', format(c.netSales)],
                        ['Profit', format(c.profit)],
                        ['Margin', formatPercent(c.margin)],
                        ['Units sold', c.quantity.toLocaleString('en-US')],
                        ['Products sold', c.products],
                        ['Share of sales', formatPercent(share)],
                      ]}
                    />
                  </div>
                }
              >
                <li className="flex flex-col gap-1.5 rounded-md px-2 py-2 transition-colors duration-200 hover:bg-hover">
                  <div className="flex items-baseline justify-between gap-3 text-base">
                    <span className="truncate">{c.name}</span>
                    <span className="tabular-nums">
                      {format(c.netSales)}
                      <span className="ml-2 w-12 text-sm text-fg-muted">
                        {formatPercent(share)}
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-sm bg-subtle" aria-hidden="true">
                    <div
                      className={cn(
                        'h-full rounded-sm',
                        index === 0 ? 'bg-chart-bar-active' : 'bg-chart-bar',
                        grow(index).className,
                      )}
                      style={{ ...grow(index).style, width: `${share}%` }}
                    />
                  </div>
                </li>
              </HoverCard>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_NAMES = [
  'Sundays',
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays',
];

/** Average net sales per weekday over the last 30 days: which days to staff for. */
export function BusiestDays({ days, today }) {
  const { format } = useMoney();
  // Today is still going, so it's left out of the averages.
  const complete = days.filter((d) => d.period !== today);
  const byDay = WEEKDAYS.map((_, wd) => {
    const rows = complete.filter((d) => parseDay(d.period).getDay() === wd);
    const total = rows.reduce((sum, d) => sum + d.netSales, 0);
    const best = rows.reduce((top, d) => (!top || d.netSales > top.netSales ? d : top), null);
    return {
      wd,
      days: rows.length,
      average: rows.length ? Math.round(total / rows.length) : 0,
      best,
    };
  });
  // Monday first, like a shop's week.
  const order = [1, 2, 3, 4, 5, 6, 0].map((wd) => byDay[wd]);
  const max = Math.max(...order.map((d) => d.average), 1);
  const busiest = order.reduce((a, b) => (b.average > a.average ? b : a));

  return (
    <Card>
      <CardHeader
        title="Busiest days"
        description={`Average net sales, last 30 days. ${WEEKDAY_NAMES[busiest.wd]} are busiest.`}
      />
      <div className="flex h-56 items-end gap-2 px-4 pt-4 pb-3">
        {order.map((d, index) => (
          <HoverCard
            key={d.wd}
            side="top"
            align="center"
            content={
              <div className="flex flex-col">
                <HoverCardHeader
                  title={WEEKDAY_NAMES[d.wd]}
                  meta={`${d.days} in the last 30 days`}
                />
                <HoverCardRows
                  rows={[
                    ['Average', format(d.average)],
                    d.best && [
                      'Best',
                      `${format(d.best.netSales)} on ${formatDate(parseDay(d.best.period))}`,
                    ],
                    d.best && ['Sales that day', d.best.sales],
                  ]}
                />
              </div>
            }
          >
            <div className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
              <span className="text-xs text-fg-muted tabular-nums opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                {format(d.average).replace(/\.\d+$/, '')}
              </span>
              <div
                aria-hidden="true"
                className={cn(
                  'w-full max-w-10 rounded-t-sm transition-colors duration-200',
                  d === busiest
                    ? 'bg-chart-bar-active'
                    : 'bg-chart-bar group-hover:bg-chart-bar-active/70',
                  grow(index, 'y').className,
                )}
                style={{
                  ...grow(index, 'y').style,
                  height: `${Math.max(4, (d.average / max) * 100)}%`,
                }}
              />
              <span
                className={cn('text-xs', d === busiest ? 'font-medium text-fg' : 'text-fg-muted')}
              >
                {WEEKDAYS[d.wd]}
              </span>
            </div>
          </HoverCard>
        ))}
      </div>
      <ul className="sr-only">
        {order.map((d) => (
          <li key={d.wd}>
            {WEEKDAY_NAMES[d.wd]}: average {format(d.average)}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function StockPreview({ p }) {
  const { format } = useMoney();
  return (
    <div className="flex flex-col">
      <HoverCardHeader
        icon={Package}
        title={p.name}
        meta={`${p.sku}${p.category?.name ? ` · ${p.category.name}` : ''}`}
      />
      <HoverCardRows
        rows={[
          ['In stock', p.stock <= 0 ? 'None' : p.stock],
          ['Reorder level', p.reorderLevel],
          ['Selling price', format(p.sellingPrice)],
          p.buyingPrice !== undefined && ['Cost', format(p.buyingPrice)],
          p.marginPercent !== undefined && ['Margin', formatPercent(p.marginPercent)],
        ]}
      />
    </div>
  );
}

export function LowStockCard({ lowStock }) {
  return (
    <Card>
      <CardHeader
        title="Low stock"
        description={
          lowStock.lowStock
            ? `${lowStock.lowStock} ${lowStock.lowStock === 1 ? 'product is' : 'products are'} at or below the reorder level`
            : 'Everything is above its reorder level'
        }
        actions={
          lowStock.lowStock > 0 && (
            <Link to="/stock/low" className="text-sm font-medium text-accent hover:underline">
              View all
            </Link>
          )
        }
      />
      {lowStock.products.length > 0 && (
        <ul className="divide-y divide-border">
          {lowStock.products.map((p, index) => (
            <li
              key={p.id}
              className="flex animate-rise-in items-center justify-between gap-3 px-4 py-2.5 transition-colors duration-200 hover:bg-hover"
              style={{ animationDelay: `${index * 40}ms` }}
            >
              <HoverCard side="right" content={<StockPreview p={p} />}>
                <Link
                  to={`/products?product=${p.id}`}
                  className="flex min-w-0 flex-col hover:underline"
                >
                  <span className="truncate">{p.name}</span>
                  <span className="font-mono text-xs text-fg-muted">{p.sku}</span>
                </Link>
              </HoverCard>
              <span className="shrink-0 text-right text-sm tabular-nums">
                <span
                  className={p.stock <= 0 ? 'font-medium text-danger' : 'font-medium text-warning'}
                >
                  {p.stock <= 0 ? 'Out' : `${p.stock} left`}
                </span>
                <span className="block text-xs text-fg-muted">reorder at {p.reorderLevel}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function SalePreview({ sale }) {
  const { format } = useMoney();
  return (
    <div className="flex flex-col">
      <HoverCardHeader
        icon={ReceiptText}
        title={<span className="font-mono">{sale.invoiceNo}</span>}
        meta={formatRelative(sale.createdAt)}
      />
      <HoverCardRows
        rows={[
          ['Customer', sale.customer?.name ?? 'Walk-in'],
          ['Cashier', sale.cashier.name],
          ['Items', sale.itemCount],
          ['Payment', PAYMENT_METHOD_LABELS[sale.paymentMethod]],
          ['Status', SALE_STATUS_LABELS[sale.status]],
          ['Total', format(sale.total)],
          sale.profit !== undefined && ['Profit', format(sale.profit)],
        ]}
      />
    </div>
  );
}

export function RecentSales({ sales, highlightId }) {
  const { format } = useMoney();
  return (
    <Card>
      <CardHeader
        title="Recent sales"
        actions={
          <Link to="/sales" className="text-sm font-medium text-accent hover:underline">
            All sales
          </Link>
        }
      />
      {sales.length === 0 ? (
        <p className="px-4 py-6 text-center text-fg-muted">No sales yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {sales.map((sale) => (
            <li
              key={sale.id}
              className={cn(
                'transition-colors duration-700',
                sale.id === highlightId && 'animate-pop-in bg-accent-tint',
              )}
            >
              <HoverCard side="left" content={<SalePreview sale={sale} />}>
                <Link
                  to={`/sales/${sale.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors duration-200 hover:bg-hover"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="font-mono text-sm font-medium whitespace-nowrap">
                      {sale.invoiceNo}
                    </span>
                    <span className="truncate text-xs text-fg-muted">
                      {formatRelative(sale.createdAt)} · {sale.customer?.name ?? 'Walk-in'}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">{format(sale.total)}</span>
                </Link>
              </HoverCard>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
