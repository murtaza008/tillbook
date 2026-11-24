import { Plus } from 'lucide-react';
import { HoverCard, HoverCardHeader, HoverCardRows } from '@/components/ui/HoverCard';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';

/** Stock left to sell once what's already in the cart is taken off. */
function stockNote(available, reorderLevel) {
  if (available <= 0) return { text: 'Out of stock', tone: 'text-danger' };
  if (available <= reorderLevel) return { text: `${available} left`, tone: 'text-warning' };
  return { text: `${available} in stock`, tone: 'text-fg-muted' };
}

function InCart({ quantity }) {
  if (!quantity) return null;
  return (
    <span className="rounded-sm bg-accent-tint px-1.5 py-px text-xs font-medium text-accent tabular-nums">
      {quantity} in cart
    </span>
  );
}

/** Product details on a long hover: never in the way of a quick tap. */
function ProductHover({ product, categoryName, children }) {
  const { format } = useMoney();
  return (
    <HoverCard
      side="bottom"
      openDelay={900}
      content={
        <div className="flex flex-col">
          <HoverCardHeader
            title={product.name}
            meta={[product.brand, categoryName].filter(Boolean).join(' · ')}
          />
          <HoverCardRows
            rows={[
              ['Price', format(product.sellingPrice)],
              [
                'SKU',
                <span key="sku" className="font-mono">
                  {product.sku}
                </span>,
              ],
              product.barcode && [
                'Barcode',
                <span key="barcode" className="font-mono">
                  {product.barcode}
                </span>,
              ],
              ['In stock', product.stock],
              ['Reorder level', product.reorderLevel],
            ]}
          />
        </div>
      }
    >
      {children}
    </HoverCard>
  );
}

/** Cards appear one after another (the first couple of dozen; the rest at once). */
const stagger = (index) => ({ animationDelay: `${Math.min(index, 24) * 14}ms` });

/**
 * Search results as cards (grid) or rows (list). `activeIndex` is the keyboard highlight:
 * Enter in the search field adds that product.
 */
export function ProductResults({
  items,
  view,
  activeIndex,
  inCart,
  onAdd,
  onHover,
  categoryName = () => '',
}) {
  const { format } = useMoney();

  if (view === 'list') {
    return (
      <ul
        aria-label="Products"
        className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface"
      >
        {items.map((product, index) => {
          const quantity = inCart(product.id);
          const available = product.stock - quantity;
          const note = stockNote(available, product.reorderLevel);
          return (
            <li key={product.id} className="animate-rise-in" style={stagger(index)}>
              <button
                type="button"
                data-active={index === activeIndex || undefined}
                disabled={available <= 0}
                onClick={(event) => onAdd(product, event)}
                onPointerEnter={() => onHover(index)}
                className={cn(
                  'flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left transition-colors duration-100',
                  'hover:bg-subtle data-[active]:bg-subtle data-[active]:shadow-[inset_2px_0_0_var(--c-accent)]',
                  'disabled:cursor-not-allowed disabled:opacity-55',
                  'focus-visible:-outline-offset-2',
                )}
              >
                <span className="sr-only">Add </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-medium">{product.name}</span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {format(product.sellingPrice)}
                    </span>
                  </span>
                  <span className="flex items-center justify-between gap-3">
                    <span className="truncate font-mono text-xs text-fg-muted">
                      {product.sku}
                      {product.barcode && ` · ${product.barcode}`}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <InCart quantity={quantity} />
                      <span className={cn('text-xs tabular-nums', note.tone)}>{note.text}</span>
                    </span>
                  </span>
                </span>
                <Plus
                  size={16}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="shrink-0 text-fg-muted"
                />
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <ul
      aria-label="Products"
      className="grid grid-cols-[repeat(auto-fill,minmax(164px,1fr))] gap-2"
    >
      {items.map((product, index) => {
        const quantity = inCart(product.id);
        const available = product.stock - quantity;
        const note = stockNote(available, product.reorderLevel);
        return (
          <li key={product.id} className="flex animate-rise-in" style={stagger(index)}>
            <ProductHover product={product} categoryName={categoryName(product.category)}>
              <button
                type="button"
                data-active={index === activeIndex || undefined}
                disabled={available <= 0}
                onClick={(event) => onAdd(product, event)}
                onPointerEnter={() => onHover(index)}
                className={cn(
                  'flex min-h-[104px] w-full flex-col gap-1 rounded-lg border border-border bg-surface p-3 text-left',
                  'shadow-card transition-[border-color,background-color,box-shadow,translate,scale] duration-200 ease-out',
                  'hover:-translate-y-0.5 hover:border-border-strong hover:shadow-lift active:scale-[0.97] active:duration-75',
                  'data-[active]:border-accent data-[active]:ring-1 data-[active]:ring-accent',
                  'disabled:cursor-not-allowed disabled:bg-subtle disabled:opacity-60',
                )}
              >
                <span className="sr-only">Add </span>
                <span className="line-clamp-2 leading-snug font-medium">{product.name}</span>
                <span className="truncate font-mono text-xs text-fg-muted">{product.sku}</span>
                <span className="mt-auto flex items-end justify-between gap-2 pt-1">
                  <span className="text-md font-semibold tabular-nums">
                    {format(product.sellingPrice)}
                  </span>
                  <span className="flex flex-col items-end gap-0.5">
                    <InCart quantity={quantity} />
                    <span className={cn('text-xs tabular-nums', note.tone)}>{note.text}</span>
                  </span>
                </span>
              </button>
            </ProductHover>
          </li>
        );
      })}
    </ul>
  );
}

/** Category filter chips. `counts` maps category id → number of sellable products. */
export function CategoryChips({ categories, counts, value, onChange, total }) {
  const chip = (id, label, count) => {
    const active = value === id;
    return (
      <button
        key={id ?? 'all'}
        type="button"
        aria-pressed={active}
        onClick={() => onChange(id)}
        className={cn(
          'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium transition-colors duration-100',
          active
            ? 'border-accent bg-accent-tint text-accent'
            : 'border-border bg-surface text-fg-secondary hover:border-border-strong hover:text-fg',
        )}
      >
        {label}
        <span className={cn('text-xs tabular-nums', active ? 'text-accent/80' : 'text-fg-muted')}>
          {count}
        </span>
      </button>
    );
  };

  return (
    <div
      role="group"
      aria-label="Filter by category"
      className="-mx-1 flex scrollbar-thin gap-1.5 overflow-x-auto mask-r-from-[calc(100%-32px)] px-1 pb-1 xl:flex-wrap xl:overflow-visible xl:mask-none"
    >
      {chip(null, 'All', total)}
      {categories.filter((c) => counts.get(c.id)).map((c) => chip(c.id, c.name, counts.get(c.id)))}
    </div>
  );
}
