import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Link } from 'react-router';
import { PAYMENT_METHOD_LABELS } from '@tillbook/shared/constants';
import { Card, CardHeader } from '@/components/ui/Card';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { formatPercent, formatRelative } from '@/lib/format';

/** Change against last week, as a percentage, or null when there's nothing to compare. */
function change(value, previous) {
  if (!previous) return null;
  return ((value - previous) / Math.abs(previous)) * 100;
}

export function KpiTile({ label, value, previous, format, weekday }) {
  const pct = change(value, previous);
  const up = pct !== null && pct > 0.05;
  const down = pct !== null && pct < -0.05;
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  return (
    <div className="flex flex-col gap-1 bg-surface px-4 py-3.5">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{format(value)}</dd>
      <dd className="flex flex-wrap items-center gap-x-1 text-sm">
        {pct === null ? (
          <span className="text-fg-muted">
            {value ? `None by now last ${weekday}` : `Same as last ${weekday}`}
          </span>
        ) : (
          <>
            <span
              className={cn(
                'inline-flex items-center gap-0.5 font-medium tabular-nums',
                up && 'text-accent',
                down && 'text-danger',
                !up && !down && 'text-fg-secondary',
              )}
            >
              <Icon size={14} strokeWidth={2} aria-hidden="true" />
              {up ? '+' : ''}
              {formatPercent(pct)}
            </span>
            <span className="whitespace-nowrap text-fg-muted">vs last {weekday}</span>
          </>
        )}
      </dd>
    </div>
  );
}

/** Payment methods by takings: one hue, labels and values in text, never colour alone. */
export function PaymentSplit({ payments }) {
  const { format } = useMoney();
  const total = payments.reduce((sum, p) => sum + p.total, 0);
  return (
    <Card>
      <CardHeader title="Payment methods" description="Last 30 days" />
      <ul className="flex flex-col gap-4 p-4">
        {payments.map((p) => {
          const share = total ? (p.total / total) * 100 : 0;
          return (
            <li key={p.method} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{PAYMENT_METHOD_LABELS[p.method]}</span>
                <span className="tabular-nums">
                  {format(p.total)}
                  <span className="ml-2 text-sm text-fg-muted">{formatPercent(share)}</span>
                </span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-sm bg-subtle"
                role="img"
                aria-label={`${PAYMENT_METHOD_LABELS[p.method]}: ${formatPercent(share)} of takings, ${p.sales} sales`}
              >
                <div className="h-full rounded-sm bg-[#8E8781]" style={{ width: `${share}%` }} />
              </div>
              <span className="text-xs text-fg-muted">
                {p.sales} {p.sales === 1 ? 'sale' : 'sales'}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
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
          className="grid grid-cols-[1.25rem_1fr_auto] items-center gap-x-3 px-4 py-2"
        >
          <span className="text-sm text-fg-muted tabular-nums">{index + 1}</span>
          <div className="flex min-w-0 flex-col gap-1">
            <Link to={`/products?product=${item.product}`} className="truncate hover:underline">
              {item.name}
            </Link>
            <div className="h-1.5 overflow-hidden rounded-sm bg-subtle" aria-hidden="true">
              <div
                className="h-full rounded-sm bg-[#8E8781]"
                style={{ width: `${max ? (item[metric] / max) * 100 : 0}%` }}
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
          {lowStock.products.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <Link
                to={`/products?product=${p.id}`}
                className="flex min-w-0 flex-col hover:underline"
              >
                <span className="truncate">{p.name}</span>
                <span className="font-mono text-xs text-fg-muted">{p.sku}</span>
              </Link>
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
              <Link
                to={`/sales/${sale.id}`}
                className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-bg"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="font-mono text-sm font-medium">{sale.invoiceNo}</span>
                  <span className="truncate text-xs text-fg-muted">
                    {formatRelative(sale.createdAt)} · {sale.customer?.name ?? 'Walk-in'}
                  </span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">{format(sale.total)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
