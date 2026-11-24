import { Package, ReceiptText, Undo2, UserRound } from 'lucide-react';
import {
  PAYMENT_METHOD_LABELS,
  RETURN_REASONS,
  SALE_STATUS_LABELS,
} from '@tillbook/shared/constants';
import { HoverCard, HoverCardHeader, HoverCardRows } from '@/components/ui/HoverCard';
import { useMoney } from '@/hooks/useMoney';
import { formatDateTime, formatPercent, formatRelative } from '@/lib/format';

/*
 * Hover previews used across the lists: the main facts about a sale, product, customer or
 * return, without opening it. Each takes the row the list already has (no extra request),
 * and shows cost or profit only if the server sent it (admins).
 */

export function SalePreview({ sale }) {
  const { format } = useMoney();
  return (
    <div className="flex flex-col">
      <HoverCardHeader
        icon={ReceiptText}
        title={<span className="font-mono">{sale.invoiceNo}</span>}
        meta={`${formatDateTime(sale.createdAt)} · ${formatRelative(sale.createdAt)}`}
      />
      <HoverCardRows
        rows={[
          ['Customer', sale.customer?.name ?? 'Walk-in'],
          ['Cashier', sale.cashier?.name],
          ['Items', sale.itemCount],
          ['Payment', PAYMENT_METHOD_LABELS[sale.paymentMethod]],
          ['Status', SALE_STATUS_LABELS[sale.status]],
          ['Total', format(sale.total)],
          sale.refundedTotal > 0 && ['Refunded', format(-sale.refundedTotal)],
          sale.profit !== undefined && ['Profit', format(sale.profit)],
        ]}
      />
    </div>
  );
}

export function ProductPreview({ product: p }) {
  const { format } = useMoney();
  return (
    <div className="flex flex-col">
      <HoverCardHeader
        icon={Package}
        title={p.name}
        meta={[p.sku, p.brand, p.category?.name].filter(Boolean).join(' · ')}
      />
      <HoverCardRows
        rows={[
          ['Price', format(p.sellingPrice)],
          p.buyingPrice !== undefined && ['Cost', format(p.buyingPrice)],
          p.marginPercent !== undefined && ['Margin', formatPercent(p.marginPercent)],
          ['In stock', p.stock],
          ['Reorder level', p.reorderLevel],
          p.barcode && [
            'Barcode',
            <span key="b" className="font-mono">
              {p.barcode}
            </span>,
          ],
          p.updatedAt && ['Last changed', formatRelative(p.updatedAt)],
        ]}
      />
    </div>
  );
}

export function CustomerPreview({ customer: c }) {
  const { format } = useMoney();
  return (
    <div className="flex flex-col">
      <HoverCardHeader
        icon={UserRound}
        title={c.name}
        meta={[c.phone, c.email].filter(Boolean).join(' · ') || 'No contact details'}
      />
      <HoverCardRows
        rows={[
          ['Visits', c.visits],
          ['Total spent', format(c.totalSpent)],
          ['Average visit', format(c.visits ? Math.round(c.totalSpent / c.visits) : 0)],
          ['Last purchase', c.lastPurchaseAt ? formatRelative(c.lastPurchaseAt) : 'Never'],
        ]}
      />
    </div>
  );
}

export function ReturnPreview({ ret }) {
  const { format } = useMoney();
  return (
    <div className="flex flex-col">
      <HoverCardHeader
        icon={Undo2}
        title={<span className="font-mono">{ret.number}</span>}
        meta={`Against ${ret.sale?.invoiceNo} · ${formatRelative(ret.createdAt)}`}
      />
      <HoverCardRows
        rows={[
          ['Customer', ret.customer?.name ?? 'Walk-in'],
          ['Items', ret.itemCount],
          ['Reason', RETURN_REASONS[ret.reason]],
          ['Refunded by', PAYMENT_METHOD_LABELS[ret.refundMethod]],
          ['Processed by', ret.user?.name],
          ['Refund', format(ret.totalRefund)],
        ]}
      />
    </div>
  );
}

/** Wraps a list cell so hovering it shows the preview. */
export function Preview({ content, children, side = 'right' }) {
  return (
    <HoverCard side={side} openDelay={450} content={content}>
      <span className="w-fit max-w-full cursor-default">{children}</span>
    </HoverCard>
  );
}

/** Initials in a circle, for people in lists. */
export function Initials({ name }) {
  const initials = (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
  return (
    <span
      aria-hidden="true"
      className="grid size-7 shrink-0 place-items-center rounded-full border border-border bg-subtle text-xs font-medium text-fg-secondary"
    >
      {initials}
    </span>
  );
}
