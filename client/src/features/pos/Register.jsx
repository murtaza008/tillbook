import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, List, ScanBarcode, ShoppingCart } from 'lucide-react';
import { computeSale } from '@tillbook/shared/sale';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Drawer, DrawerContent } from '@/components/ui/Drawer';
import { Kbd } from '@/components/ui/Kbd';
import { Skeleton } from '@/components/ui/Skeleton';
import { Segmented } from '@/components/ui/Segmented';
import { toast } from '@/components/ui/Toast';
import { settingsQuery } from '@/features/settings/api';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useIsMobile, useMediaQuery } from '@/hooks/useMediaQuery';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { inputBase } from '@/components/ui/Input';
import { posCatalogQuery, useCreateSale } from './api';
import {
  addProduct,
  cartIssues,
  emptyCart,
  moveSelection,
  quantityInCart,
  removeLine,
  saleRequest,
  selectLine,
  setCartDiscount,
  setCustomer,
  setLineDiscount,
  setQuantity,
  syncWithCatalog,
} from './cart';
import { useCart } from './cart-store';
import { SEARCH_INPUT_ID } from './constants';
import { CartPanel } from './CartPanel';
import { CheckoutDialog } from './CheckoutDialog';
import { DiscountDialog } from './DiscountDialog';
import { CategoryChips, ProductResults } from './ProductResults';
import { buildIndex, findByCode, searchCatalog } from './search';
import { flyToCart } from './fly';
import { playErrorTone } from './sound';
import { PageTitle } from '@/components/ui/PageTitle';

const NO_PRODUCTS = [];
const RESULT_LIMIT = 60;
// A long run of digits is a scanned barcode: never fall back to a fuzzy match for it.
const BARCODE_LIKE = /^\d{6,}$/;
const RELOAD_CODES = new Set(['INSUFFICIENT_STOCK', 'PRICE_CHANGED', 'VALIDATION_ERROR']);

const isTextField = (el) =>
  el instanceof HTMLElement &&
  (el.isContentEditable ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button'].includes(el.type)));

const SHORTCUTS = [
  ['F2', 'Search'],
  ['Enter', 'Add'],
  ['↑ ↓', 'Select item'],
  ['+ −', 'Quantity'],
  ['Del', 'Remove'],
  ['F4', 'Discount'],
  ['F9', 'Checkout'],
  ['Esc', 'Clear search'],
];

function ShortcutBar() {
  return (
    <div
      aria-label="Keyboard shortcuts"
      className="hidden h-9 shrink-0 items-center gap-4 overflow-x-auto border-t border-border bg-surface px-4 text-sm text-fg-muted lg:flex"
    >
      {SHORTCUTS.map(([key, label]) => (
        <span key={label} className="flex shrink-0 items-center gap-1.5">
          <Kbd>{key}</Kbd>
          {label}
        </span>
      ))}
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(164px,1fr))] gap-2" aria-hidden="true">
      {Array.from({ length: 18 }, (_, i) => (
        <Skeleton key={i} className="h-[104px] rounded-lg" />
      ))}
    </div>
  );
}

/** Message for a product that can't go into the cart any more. */
function limitMessage(product, inCart) {
  if (product.stock <= 0) return `“${product.name}” is out of stock.`;
  return inCart >= product.stock
    ? `All ${product.stock} of “${product.name}” are already in the cart.`
    : `Only ${product.stock} of “${product.name}” in stock.`;
}

export function Register({ user, onSaleComplete }) {
  const { format } = useMoney();
  const queryClient = useQueryClient();
  const catalog = useQuery(posCatalogQuery);
  const settings = useQuery(settingsQuery);
  const taxRate = settings.data?.taxRate ?? 0;
  const [cart, store] = useCart(user.id);
  const createSale = useCreateSale();
  const isMobile = useIsMobile();
  const finePointer = useMediaQuery('(pointer: fine)');

  const products = catalog.data?.products ?? NO_PRODUCTS;
  const productsById = new Map(products.map((p) => [p.id, p]));
  const index = buildIndex(products);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(null);
  const [view, setView] = useLocalStorage('tillbook:pos-view', 'grid');
  const [active, setActive] = useState(0);
  const [discountTarget, setDiscountTarget] = useState(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const searchRef = useRef(null);
  const pointerType = useRef('mouse');

  // Prices and names follow the latest catalogue, so the cart never shows a stale price.
  useEffect(() => {
    if (!catalog.data) return;
    const byId = new Map(catalog.data.products.map((p) => [p.id, p]));
    store.set(syncWithCatalog(store.get(), byId));
  }, [catalog.data, store]);

  const results = searchCatalog(index, query, { category, limit: RESULT_LIMIT });
  const activeIndex = Math.min(active, results.items.length - 1);
  const counts = new Map();
  for (const p of products) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);

  const totals = computeSale({
    lines: cart.lines.map((l) => ({
      unitPrice: l.unitPrice,
      quantity: l.quantity,
      discount: l.discount,
    })),
    cartDiscount: cart.cartDiscount,
    taxRate,
  });
  const issues = catalog.data ? cartIssues(cart, productsById) : new Map();
  const dialogOpen = checkoutOpen || clearOpen || Boolean(discountTarget) || cartOpen;

  const focusSearch = ({ select = false } = {}) => {
    const input = searchRef.current;
    if (!input) return;
    input.focus();
    if (select) input.select();
  };
  // After a tap on a tablet, don't pull focus to the search box: it would open the keyboard.
  const refocus = () => {
    if (pointerType.current !== 'touch') focusSearch();
  };

  const add = (product) => {
    const current = store.get();
    const { cart: next, result } = addProduct(current, product);
    if (result === 'limit') {
      toast.error(limitMessage(product, quantityInCart(current, product.id)), { id: 'pos-add' });
      playErrorTone();
      return false;
    }
    store.set(next);
    return true;
  };

  const categoryNames = new Map((catalog.data?.categories ?? []).map((c) => [c.id, c.name]));

  const maxFor = (productId) => productsById.get(productId)?.stock ?? Infinity;

  const changeQuantity = (productId, quantity) => {
    const { cart: next, result } = setQuantity(store.get(), productId, quantity, maxFor(productId));
    store.set(next);
    if (result === 'limit') {
      const product = productsById.get(productId);
      toast.error(`Only ${product.stock} of “${product.name}” in stock.`, { id: 'pos-add' });
      playErrorTone();
    }
  };
  const step = (productId, delta) => {
    const line = store.get().lines.find((l) => l.productId === productId);
    if (line) changeQuantity(productId, line.quantity + delta);
  };
  const remove = (productId) => store.set(removeLine(store.get(), productId));

  const openCartDiscount = () => {
    if (cart.lines.length === 0) return;
    const base = totals.subtotal - totals.lineDiscountTotal;
    setDiscountTarget({
      key: 'cart',
      kind: 'cart',
      title: 'Discount on this sale',
      description: 'Taken off the total after any item discounts.',
      base,
      discount: cart.cartDiscount,
    });
  };
  const openLineDiscount = (productId) => {
    const i = cart.lines.findIndex((l) => l.productId === productId);
    if (i === -1) return;
    const line = cart.lines[i];
    setDiscountTarget({
      key: productId,
      kind: 'line',
      productId,
      title: `Discount on “${line.name}”`,
      description: `${line.quantity} × ${format(line.unitPrice)}`,
      base: totals.lines[i].gross,
      discount: line.discount,
    });
  };
  const applyDiscount = (discount) => {
    const target = discountTarget;
    store.set(
      target.kind === 'cart'
        ? setCartDiscount(store.get(), discount)
        : setLineDiscount(store.get(), target.productId, discount),
    );
    setDiscountTarget(null);
  };

  const openCheckout = () => {
    if (cart.lines.length === 0) return;
    if (issues.size > 0) {
      toast.error('Some items can’t be sold as they are. Fix the highlighted items first.', {
        id: 'pos-checkout',
      });
      setCartOpen(isMobile);
      return;
    }
    createSale.reset();
    setCartOpen(false);
    setCheckoutOpen(true);
  };

  const submitSale = (payment) => {
    const body = saleRequest(store.get(), { ...payment, expectedTotal: totals.total });
    createSale.mutate(body, {
      onSuccess: ({ data }) => {
        store.set(emptyCart());
        setCheckoutOpen(false);
        onSaleComplete(data);
      },
      onError: (error) => {
        // Stock or prices moved under us: reload so the cart shows what changed.
        if (RELOAD_CODES.has(error.code)) catalog.refetch();
      },
    });
  };

  const onSearchKeyDown = (event) => {
    if (event.key === 'Escape') {
      if (query) {
        event.stopPropagation();
        setQuery('');
      }
      return;
    }
    if (query && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      setActive(Math.min(Math.max(activeIndex + delta, 0), results.items.length - 1));
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const input = event.currentTarget;
    const value = input.value.trim();
    if (!value) return;

    // Scanned before the catalogue arrived (right after signing in): wait for it, then
    // look the code up, instead of saying the product doesn't exist.
    if (!catalog.data) {
      queryClient
        .ensureQueryData(posCatalogQuery)
        .then((data) => resolveEntry(input, value, findByCode(data.products, value)))
        .catch(() => toast.error('Products couldn’t be loaded. Check the connection.'));
      return;
    }
    const exact = findByCode(products, value);
    resolveEntry(
      input,
      value,
      exact ?? (BARCODE_LIKE.test(value) ? null : results.items[activeIndex]),
    );
  };

  /** Add the product the cashier meant, or say clearly that nothing matched. */
  const resolveEntry = (input, value, pick) => {
    if (pick) {
      if (add(pick)) {
        setQuery('');
        setActive(0);
      } else {
        input.select();
      }
      return;
    }
    toast.error(
      BARCODE_LIKE.test(value)
        ? `No product with barcode “${value}”.`
        : `No product matches “${value}”.`,
      { id: 'pos-add' },
    );
    playErrorTone();
    // The next scan replaces the text instead of adding to it.
    input.select();
  };

  const onKey = useEffectEvent((event) => {
    const target = event.target;
    if (dialogOpen || (target instanceof Element && target.closest('[role="dialog"]'))) return;
    const inSearch = target === searchRef.current;

    if (event.key === 'F2') {
      event.preventDefault();
      focusSearch({ select: true });
      return;
    }
    if (event.key === 'F4') {
      event.preventDefault();
      if (event.shiftKey && cart.selectedId) openLineDiscount(cart.selectedId);
      else openCartDiscount();
      return;
    }
    if (event.key === 'F9') {
      event.preventDefault();
      openCheckout();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTextField(target) && !inSearch) return;

    // In the search box these keys only act on the cart while it's empty; otherwise they
    // type ("-" is common in SKUs).
    const free = !inSearch || query === '';
    const selected = cart.selectedId;
    const isPlus = event.key === '+' || event.key === '=' || event.code === 'NumpadAdd';
    const isMinus = event.key === '-' || event.code === 'NumpadSubtract';

    if (free && selected && (isPlus || isMinus)) {
      event.preventDefault();
      step(selected, isPlus ? 1 : -1);
      return;
    }
    if (free && selected && event.key === 'Delete') {
      event.preventDefault();
      remove(selected);
      return;
    }
    if (free && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      if (cart.lines.length === 0) return;
      event.preventDefault();
      store.set(moveSelection(store.get(), event.key === 'ArrowDown' ? 1 : -1));
      return;
    }
    // Type anywhere (or scan) and it lands in the search box.
    if (!inSearch && event.key.length === 1 && event.key !== ' ') focusSearch();
  });

  useEffect(() => {
    const listener = (event) => onKey(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  // Dialogs hand focus back to the scanner field, not to whatever button opened them.
  const returnFocus = (event) => {
    event.preventDefault();
    refocus();
  };

  const cartPanel = (
    <CartPanel
      cart={cart}
      totals={totals}
      taxRate={taxRate}
      issues={issues}
      maxFor={maxFor}
      onSelect={(id) => store.set(selectLine(store.get(), id))}
      onQuantity={changeQuantity}
      onStep={step}
      onRemove={remove}
      onLineDiscount={openLineDiscount}
      onCartDiscount={openCartDiscount}
      onClear={() => setClearOpen(true)}
      onCheckout={openCheckout}
      className={
        isMobile ? 'h-full' : 'w-[340px] shrink-0 border-l border-border lg:w-[380px] xl:w-[400px]'
      }
    />
  );

  return (
    <div
      className="flex h-full flex-col"
      onPointerDownCapture={(event) => {
        pointerType.current = event.pointerType;
      }}
    >
      <PageTitle>POS</PageTitle>
      <h1 className="sr-only">POS</h1>
      <div className="flex min-h-0 flex-1">
        <section aria-label="Products" className="flex min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 flex-col gap-3 border-b border-border bg-bg px-4 pt-4 pb-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <ScanBarcode
                  size={18}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted"
                />
                <input
                  ref={searchRef}
                  id={SEARCH_INPUT_ID}
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(0);
                  }}
                  onKeyDown={onSearchKeyDown}
                  autoFocus={finePointer}
                  autoComplete="off"
                  spellCheck={false}
                  enterKeyHint="search"
                  placeholder="Scan a barcode or search by name, SKU or brand"
                  aria-label="Scan a barcode or search products"
                  className={cn(
                    inputBase,
                    'h-10 pr-12 pl-10 text-md [&::-webkit-search-cancel-button]:hidden',
                  )}
                />
                <Kbd className="absolute top-1/2 right-2.5 hidden -translate-y-1/2 md:inline-flex">
                  F2
                </Kbd>
              </div>
              <Segmented
                aria-label="Result layout"
                className="h-10"
                value={view}
                onValueChange={setView}
                options={[
                  { value: 'grid', label: 'Grid', icon: LayoutGrid },
                  { value: 'list', label: 'List', icon: List },
                ]}
              />
            </div>
            {catalog.data && (
              <CategoryChips
                categories={catalog.data.categories}
                counts={counts}
                value={category}
                onChange={(id) => {
                  setCategory(id);
                  setActive(0);
                  refocus();
                }}
                total={products.length}
              />
            )}
          </div>

          <div className="min-h-0 flex-1 scrollbar-thin overflow-y-auto p-4">
            {catalog.isError && !catalog.data ? (
              <Alert title="Products couldn’t be loaded">
                {catalog.error.message}{' '}
                <Button variant="link" onClick={() => catalog.refetch()}>
                  Try again
                </Button>
              </Alert>
            ) : !catalog.data ? (
              <ResultsSkeleton />
            ) : results.items.length === 0 ? (
              <p className="py-16 text-center text-fg-muted">
                {query
                  ? `No product matches “${query.trim()}”.`
                  : products.length === 0
                    ? 'No products to sell yet. An admin can add them on the Products page.'
                    : 'No products in this category.'}
              </p>
            ) : (
              <>
                <ProductResults
                  // A new category deals its cards in again.
                  key={category ?? 'all'}
                  items={results.items}
                  categoryName={(id) => categoryNames.get(id) ?? ''}
                  view={view}
                  activeIndex={query ? activeIndex : -1}
                  inCart={(id) => quantityInCart(cart, id)}
                  onAdd={(product, event) => {
                    if (add(product)) flyToCart(event);
                    refocus();
                  }}
                  onHover={setActive}
                />
                {results.total > results.items.length && (
                  <p className="mt-3 text-center text-sm text-fg-muted">
                    Showing {results.items.length} of {results.total}. Type to narrow the list.
                  </p>
                )}
              </>
            )}
          </div>

          {isMobile && (
            <div className="flex shrink-0 items-center gap-3 border-t border-border bg-surface px-4 py-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm text-fg-muted">
                  {totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'}
                </span>
                <span data-cart-total className="w-fit text-lg font-semibold tabular-nums">
                  {format(totals.total)}
                </span>
              </div>
              <Button variant="secondary" size="lg" onClick={() => setCartOpen(true)}>
                <ShoppingCart strokeWidth={1.75} />
                View cart
              </Button>
              <Button
                variant="primary"
                size="lg"
                onClick={openCheckout}
                disabled={!cart.lines.length}
              >
                Charge
              </Button>
            </div>
          )}
        </section>

        {!isMobile && cartPanel}
      </div>

      <ShortcutBar />

      {isMobile && (
        <Drawer open={cartOpen} onOpenChange={setCartOpen}>
          <DrawerContent title="Current sale" size="sm">
            {cartPanel}
          </DrawerContent>
        </Drawer>
      )}

      <DiscountDialog
        target={discountTarget}
        onApply={applyDiscount}
        onOpenChange={(open) => !open && setDiscountTarget(null)}
        onCloseAutoFocus={returnFocus}
      />

      <CheckoutDialog
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        onCloseAutoFocus={returnFocus}
        totals={totals}
        itemCount={totals.itemCount}
        customer={cart.customer}
        onCustomer={(customer) => store.set(setCustomer(store.get(), customer))}
        onSubmit={submitSale}
        pending={createSale.isPending}
        error={createSale.error}
      />

      <ConfirmDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        title="Clear the current sale?"
        description={`${totals.itemCount} ${totals.itemCount === 1 ? 'item' : 'items'} (${format(totals.total)}) will be removed from the cart.`}
        confirmLabel="Clear sale"
        onCloseAutoFocus={returnFocus}
        onConfirm={() => {
          store.set(emptyCart());
          setClearOpen(false);
        }}
      />
    </div>
  );
}
