import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { ScanBarcode } from 'lucide-react';
import { Popover as P } from 'radix-ui';
import { useDebounced } from '@/hooks/useDebounced';
import { useMoney } from '@/hooks/useMoney';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { popoverSurface } from './DropdownMenu';
import { inputBase } from './Input';
import { Spinner } from './Spinner';

const search = (q, signal) =>
  api.get('/products', { query: { q, limit: 8 }, signal }).then((r) => r.data);

const isExact = (product, term) => product.barcode === term || product.sku === term.toUpperCase();

/**
 * Search box for picking a product by name, SKU or barcode. Barcode scanners type the
 * code and press Enter: an exact barcode/SKU match is picked straight away, even if the
 * results haven't loaded yet.
 */
export function ProductCombobox({
  onSelect,
  placeholder = 'Scan a barcode or search products',
  autoFocus = false,
  className,
  'aria-label': ariaLabel = 'Search products',
}) {
  const queryClient = useQueryClient();
  const { format } = useMoney();
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [notFound, setNotFound] = useState(null);
  const q = useDebounced(term.trim(), 150);

  const results = useQuery({
    queryKey: ['products', 'search', q],
    queryFn: ({ signal }) => search(q, signal),
    enabled: q.length >= 1,
    staleTime: 15_000,
    placeholderData: keepPreviousData,
  });
  const items = q ? (results.data ?? []) : [];

  const pick = (product) => {
    onSelect(product);
    setTerm('');
    setOpen(false);
    setNotFound(null);
  };

  const onKeyDown = async (event) => {
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (event.key !== 'Enter') return;
    const value = term.trim();
    if (!value) return;
    const loaded = items.find((p) => isExact(p, value));
    if (loaded) {
      event.preventDefault();
      pick(loaded);
      return;
    }
    // A scanner is faster than the debounce: when the results on screen aren't for what was
    // just typed (or there are none), look the code up directly instead of trusting them.
    const resultsAreStale = q !== value || items.length === 0;
    if (/^[A-Za-z0-9._/-]{4,}$/.test(value) && resultsAreStale) {
      event.preventDefault();
      setResolving(true);
      try {
        const found = await queryClient.fetchQuery({
          queryKey: ['products', 'search', value],
          queryFn: ({ signal }) => search(value, signal),
          staleTime: 15_000,
        });
        const exact = found.find((p) => isExact(p, value));
        if (exact) pick(exact);
        else setNotFound(value);
      } finally {
        setResolving(false);
      }
    }
  };

  const showList = open && term.trim().length > 0;

  return (
    <Command shouldFilter={false} loop onKeyDown={onKeyDown} className={cn('relative', className)}>
      <P.Root open={showList} onOpenChange={setOpen}>
        <P.Anchor asChild>
          <div className="relative">
            <ScanBarcode
              size={16}
              strokeWidth={1.75}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-muted"
            />
            <Command.Input
              value={term}
              onValueChange={(value) => {
                setTerm(value);
                setOpen(true);
                setNotFound(null);
              }}
              onFocus={() => setOpen(true)}
              onBlur={() => setOpen(false)}
              autoFocus={autoFocus}
              placeholder={placeholder}
              aria-label={ariaLabel}
              className={cn(inputBase, 'pr-8 pl-8')}
            />
            {(resolving || (results.isFetching && q)) && (
              <Spinner className="absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-fg-muted" />
            )}
          </div>
        </P.Anchor>
        {/* Always mounted (hidden while closed): the input's aria-controls points at the list. */}
        <P.Portal forceMount>
          <P.Content
            forceMount
            align="start"
            sideOffset={4}
            onOpenAutoFocus={(event) => event.preventDefault()}
            onInteractOutside={(event) => event.preventDefault()}
            className={cn(
              popoverSurface,
              'w-(--radix-popover-trigger-width) min-w-80 p-1',
              !showList && 'hidden',
            )}
          >
            <Command.List className="max-h-72 scrollbar-thin overflow-y-auto">
              {q && !results.isPending && items.length === 0 && (
                <Command.Empty className="px-3 py-4 text-center text-fg-muted">
                  No product matches “{term.trim()}”.
                </Command.Empty>
              )}
              {items.map((product) => (
                <Command.Item
                  key={product.id}
                  value={product.id}
                  onMouseDown={(event) => event.preventDefault()}
                  onSelect={() => pick(product)}
                  className="flex cursor-default items-center gap-3 rounded-md px-2 py-1.5 outline-none data-[selected=true]:bg-subtle"
                >
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{product.name}</span>
                    <span className="truncate font-mono text-xs text-fg-muted">
                      {product.sku}
                      {product.barcode && ` · ${product.barcode}`}
                    </span>
                  </div>
                  <div className="flex shrink-0 flex-col items-end text-sm tabular-nums">
                    <span>{format(product.sellingPrice)}</span>
                    <span
                      className={cn(
                        'text-xs',
                        product.stockStatus === 'out'
                          ? 'text-danger'
                          : product.stockStatus === 'low'
                            ? 'text-warning'
                            : 'text-fg-muted',
                      )}
                    >
                      {product.stock} in stock
                    </span>
                  </div>
                </Command.Item>
              ))}
            </Command.List>
          </P.Content>
        </P.Portal>
      </P.Root>
      {notFound && (
        <p role="alert" className="mt-1 text-sm text-danger">
          No product with barcode or SKU “{notFound}”.
        </p>
      )}
    </Command>
  );
}
