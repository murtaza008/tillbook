import { useEffect, useRef, useState } from 'react';
import { Minus, Percent, Plus, ScanBarcode, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/Kbd';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';

const describeDiscount = (discount, format) =>
  discount.type === 'percent' ? `${discount.value}% off` : `${format(discount.value)} off`;

function QuantityStepper({ line, max, onChange, onStep }) {
  const [draft, setDraft] = useState(null);
  const commit = () => {
    if (draft === null) return;
    const value = Number.parseInt(draft, 10);
    if (Number.isInteger(value) && value > 0) onChange(value);
    setDraft(null);
  };

  return (
    <div className="flex h-8 items-center rounded-md border border-border-strong bg-surface">
      <button
        type="button"
        onClick={() => onStep(-1)}
        disabled={line.quantity <= 1}
        aria-label={`Decrease quantity of ${line.name}`}
        className="grid h-full w-8 place-items-center rounded-l-md text-fg-secondary hover:bg-subtle disabled:opacity-40"
      >
        <Minus size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        value={draft ?? String(line.quantity)}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, '').slice(0, 5))}
        onFocus={(event) => event.target.select()}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
            event.currentTarget.blur();
          }
          if (event.key === 'Escape') {
            setDraft(null);
            event.currentTarget.blur();
          }
        }}
        aria-label={`Quantity of ${line.name}`}
        className="h-full w-10 border-x border-border bg-transparent text-center font-medium tabular-nums focus-visible:ring-2 focus-visible:ring-accent/30 focus-visible:outline-none"
      />
      <button
        type="button"
        onClick={() => onStep(1)}
        disabled={line.quantity >= max}
        aria-label={`Increase quantity of ${line.name}`}
        className="grid h-full w-8 place-items-center rounded-r-md text-fg-secondary hover:bg-subtle disabled:opacity-40"
      >
        <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}

function CartLine({
  line,
  computed,
  selected,
  issue,
  max,
  onSelect,
  onQuantity,
  onStep,
  onDiscount,
  onRemove,
}) {
  const { format } = useMoney();
  return (
    <li
      data-product={line.productId}
      aria-current={selected || undefined}
      onClick={onSelect}
      className={cn(
        // A new line slides in; the background follows the selection.
        'flex animate-rise-in cursor-default flex-col gap-2 px-4 py-3 transition-colors duration-150',
        selected ? 'bg-subtle shadow-[inset_2px_0_0_var(--c-accent)]' : 'hover:bg-bg',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{line.name}</span>
          <span className="truncate text-xs text-fg-muted">
            <span className="font-mono">{line.sku}</span> · {format(line.unitPrice)} each
          </span>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <span key={computed.lineTotal} className="animate-pop-in font-medium tabular-nums">
            {format(computed.lineTotal)}
          </span>
          {computed.lineDiscount > 0 && (
            <span className="text-xs text-fg-muted tabular-nums line-through">
              {format(computed.gross)}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1">
        <QuantityStepper line={line} max={max} onChange={onQuantity} onStep={onStep} />
        <div className="ml-auto flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={(event) => {
              event.stopPropagation();
              onDiscount();
            }}
            className={cn(line.discount && 'text-accent')}
            aria-label={`Discount on ${line.name}`}
          >
            <Percent strokeWidth={1.75} />
            {line.discount ? describeDiscount(line.discount, format) : 'Discount'}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={(event) => {
              event.stopPropagation();
              onRemove();
            }}
            aria-label={`Remove ${line.name}`}
          >
            <X strokeWidth={1.75} />
          </Button>
        </div>
      </div>

      {issue && (
        <p role="alert" className="text-sm text-danger">
          {issue.type === 'unavailable'
            ? 'No longer sold. Remove it to continue.'
            : issue.available > 0
              ? `Only ${issue.available} in stock. Lower the quantity to continue.`
              : 'Out of stock. Remove it to continue.'}
        </p>
      )}
    </li>
  );
}

function Row({ label, value, action, className }) {
  return (
    <div className={cn('flex items-center justify-between gap-3', className)}>
      <span className="flex items-center gap-1.5 text-fg-secondary">
        {label}
        {action}
      </span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

export function CartPanel({
  cart,
  totals,
  taxRate,
  issues,
  maxFor,
  onSelect,
  onQuantity,
  onStep,
  onRemove,
  onLineDiscount,
  onCartDiscount,
  onClear,
  onCheckout,
  className,
}) {
  const { format } = useMoney();
  const listRef = useRef(null);
  const empty = cart.lines.length === 0;
  const blocked = issues.size > 0;

  // Keep the selected line in view as the selection moves with the keyboard or a scan.
  useEffect(() => {
    if (!cart.selectedId) return;
    listRef.current
      ?.querySelector(`[data-product="${cart.selectedId}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [cart.selectedId, cart.lines.length]);

  return (
    <section
      aria-label="Current sale"
      className={cn('flex min-h-0 flex-col bg-surface', className)}
    >
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          Current sale
          {!empty && (
            <span className="rounded-sm bg-subtle px-1.5 text-xs font-medium text-fg-secondary tabular-nums ring-1 ring-border ring-inset">
              {totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'}
            </span>
          )}
        </h2>
        {!empty && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            <Trash2 strokeWidth={1.75} />
            Clear
          </Button>
        )}
      </header>

      {empty ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
          <span className="grid size-10 place-items-center rounded-md border border-border text-fg-muted">
            <ScanBarcode size={20} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <p className="text-fg-muted">Scan a barcode or pick a product to start a sale.</p>
        </div>
      ) : (
        <ul
          ref={listRef}
          aria-label="Cart items"
          className="min-h-0 flex-1 scrollbar-thin divide-y divide-border overflow-y-auto"
        >
          {cart.lines.map((line, i) => (
            <CartLine
              key={line.productId}
              line={line}
              computed={totals.lines[i]}
              selected={cart.selectedId === line.productId}
              issue={issues.get(line.productId)}
              max={maxFor(line.productId)}
              onSelect={() => onSelect(line.productId)}
              onQuantity={(q) => onQuantity(line.productId, q)}
              onStep={(step) => onStep(line.productId, step)}
              onDiscount={() => onLineDiscount(line.productId)}
              onRemove={() => onRemove(line.productId)}
            />
          ))}
        </ul>
      )}

      <footer className="shrink-0 border-t border-border px-4 pt-3 pb-4">
        <div className="flex flex-col gap-1.5 text-base">
          <Row label="Subtotal" value={format(totals.subtotal)} />
          {totals.lineDiscountTotal > 0 && (
            <Row label="Item discounts" value={format(-totals.lineDiscountTotal)} />
          )}
          {cart.cartDiscount ? (
            <Row
              label={
                cart.cartDiscount.type === 'percent'
                  ? `Sale discount (${cart.cartDiscount.value}%)`
                  : 'Sale discount'
              }
              action={
                <Button variant="link" size="sm" onClick={onCartDiscount} className="text-sm">
                  Edit
                </Button>
              }
              value={format(-totals.cartDiscountAmount)}
            />
          ) : (
            <Row
              label={
                <Button
                  variant="link"
                  size="sm"
                  onClick={onCartDiscount}
                  disabled={empty}
                  className="text-base"
                >
                  Add discount
                </Button>
              }
              action={<Kbd className="hidden md:inline-flex">F4</Kbd>}
              value=""
            />
          )}
          {taxRate > 0 && <Row label={`Tax (${taxRate}%)`} value={format(totals.taxTotal)} />}
        </div>

        <div className="mt-3 flex items-baseline justify-between border-t border-border pt-3">
          <span className="font-medium">Total</span>
          <span
            data-cart-total
            className="origin-right text-xl font-semibold tabular-nums"
            aria-live="polite"
          >
            <span key={totals.total} className="inline-block animate-pop-in">
              {format(totals.total)}
            </span>
          </span>
        </div>

        <Button
          variant="primary"
          size="lg"
          onClick={onCheckout}
          disabled={empty || blocked}
          className="mt-3 h-12 w-full text-md [&>span:first-child]:w-full [&>span:first-child]:justify-between"
        >
          <span>Charge {format(totals.total)}</span>
          <Kbd className="hidden border-on-accent/30 bg-on-accent/10 text-on-accent shadow-none md:inline-flex">
            F9
          </Kbd>
        </Button>
        {blocked && (
          <p className="mt-2 text-center text-sm text-danger">
            Fix the highlighted items to continue.
          </p>
        )}
      </footer>
    </section>
  );
}
