import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import {
  ArrowLeftRight,
  ArrowRight,
  History,
  PackagePlus,
  Pencil,
  ReceiptText,
  SlidersHorizontal,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Drawer, DrawerContent } from '@/components/ui/Drawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton, SkeletonText } from '@/components/ui/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useIsAdmin } from '@/hooks/useCurrentUser';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime, formatPercent } from '@/lib/format';
import { productMovementsQuery } from '@/features/stock/api';
import { MovementReference, MovementType, QuantityChange } from '@/features/stock/MovementCells';
import { priceHistoryQuery, productQuery, productSalesQuery } from './api';
import { STOCK_LABELS } from './constants';

const SOURCE_LABELS = {
  created: 'Added',
  manual: 'Edited',
  stock_in: 'Stock received',
  import: 'Import',
};

function Stat({ label, children, tone }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3">
      <span className="text-sm text-fg-muted">{label}</span>
      <span className={cn('text-lg font-semibold tabular-nums', tone)}>{children}</span>
    </div>
  );
}

function DetailRow({ label, children }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3 py-2">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="min-w-0 text-fg">{children}</dd>
    </div>
  );
}

function PriceHistory({ productId, isAdmin }) {
  const { format } = useMoney();
  const history = useQuery(priceHistoryQuery(productId));

  if (history.isPending) {
    return (
      <div className="flex flex-col gap-3 py-2">
        {[0, 1, 2].map((i) => (
          <SkeletonText key={i} className="w-full" />
        ))}
      </div>
    );
  }
  if (!history.data?.length) {
    return <EmptyState icon={History} title="No price changes yet" className="py-10" />;
  }

  const change = (before, after) =>
    before === null || before === undefined || before === after ? (
      <span className="tabular-nums">{format(after)}</span>
    ) : (
      <span className="inline-flex items-center gap-1.5 tabular-nums">
        <span className="text-fg-muted line-through">{format(before)}</span>
        <ArrowRight
          size={12}
          strokeWidth={1.75}
          aria-label="changed to"
          className="text-fg-faint"
        />
        {format(after)}
      </span>
    );

  return (
    <ol className="flex flex-col">
      {history.data.map((row) => (
        <li
          key={row.id}
          className="flex flex-col gap-1 border-b border-border py-3 last:border-b-0"
        >
          <div className="flex items-center justify-between gap-3 text-sm text-fg-muted">
            <span>
              {SOURCE_LABELS[row.source] ?? row.source}
              {row.userName && ` by ${row.userName}`}
            </span>
            <time dateTime={row.createdAt}>{formatDateTime(row.createdAt)}</time>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <span>
              <span className="mr-2 text-fg-muted">Price</span>
              {change(row.previousSellingPrice, row.sellingPrice)}
            </span>
            {isAdmin && (
              <span>
                <span className="mr-2 text-fg-muted">Cost</span>
                {change(row.previousBuyingPrice, row.buyingPrice)}
              </span>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

function ProductMovements({ productId }) {
  const movements = useQuery(productMovementsQuery(productId));
  if (movements.isPending) {
    return (
      <div className="flex flex-col gap-3 py-2">
        {[0, 1, 2].map((i) => (
          <SkeletonText key={i} className="w-full" />
        ))}
      </div>
    );
  }
  if (!movements.data?.length) {
    return (
      <EmptyState
        icon={ArrowLeftRight}
        title="No stock movements yet"
        description="Every receipt, sale, return and adjustment of this product will be listed here."
        className="py-10"
      />
    );
  }
  return (
    <ol className="flex flex-col">
      {movements.data.map((m) => (
        <li
          key={m.id}
          className="grid grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-border py-2.5 last:border-b-0"
        >
          <MovementType type={m.type} />
          <div className="flex min-w-0 flex-col">
            <MovementReference movement={m} />
            <span className="text-xs text-fg-muted">
              {formatDateTime(m.createdAt)}
              {m.userName && ` · ${m.userName}`}
            </span>
          </div>
          <div className="flex flex-col items-end">
            <QuantityChange quantity={m.quantity} />
            <span className="text-xs text-fg-muted tabular-nums">→ {m.balanceAfter}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

function ProductSales({ productId, isAdmin }) {
  const { format } = useMoney();
  const sales = useQuery(productSalesQuery(productId));
  if (sales.isPending) {
    return (
      <div className="flex flex-col gap-3 py-2">
        {[0, 1, 2].map((i) => (
          <SkeletonText key={i} className="w-full" />
        ))}
      </div>
    );
  }
  if (!sales.data?.length) {
    return (
      <EmptyState
        icon={ReceiptText}
        title="No sales yet"
        description="The last 20 sales of this product will be listed here."
        className="py-10"
      />
    );
  }
  return (
    <ol className="flex flex-col">
      {sales.data.map((s) => (
        <li
          key={s.saleId}
          className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-border py-2.5 last:border-b-0"
        >
          <div className="flex min-w-0 flex-col">
            <Link
              to={`/sales/${s.saleId}`}
              className="w-fit font-mono text-sm font-medium text-accent hover:underline"
            >
              {s.invoiceNo}
            </Link>
            <span className="text-xs text-fg-muted">
              {formatDateTime(s.createdAt)} · {s.cashierName}
            </span>
          </div>
          <div className="flex flex-col items-end">
            <span className="tabular-nums">
              {s.quantity} × {format(s.unitPrice)}
            </span>
            <span className="text-xs text-fg-muted tabular-nums">
              {format(s.lineTotal)}
              {isAdmin && ` · ${format(s.profit)} profit`}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

function DrawerSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-5">
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
      {[0, 1, 2, 3, 4].map((i) => (
        <SkeletonText key={i} className="w-3/4" />
      ))}
    </div>
  );
}

/** Product detail panel. Opened by row click; the id lives in the URL (?product=). */
export function ProductDrawer({
  productId,
  onOpenChange,
  onEdit,
  onReceive,
  onAdjust,
  onRestore,
  restoring,
}) {
  const isAdmin = useIsAdmin();
  const { format } = useMoney();
  const query = useQuery(productQuery(productId));
  const product = query.data;

  return (
    <Drawer open={Boolean(productId)} onOpenChange={onOpenChange}>
      <DrawerContent
        size="lg"
        title={product?.name ?? 'Product'}
        description={product ? <span className="font-mono">{product.sku}</span> : undefined}
        actions={
          isAdmin &&
          product &&
          !product.deletedAt && (
            <>
              <Button size="sm" variant="ghost" asChild>
                <Link to={`/activity?entityId=${product.id}`}>
                  <History strokeWidth={1.75} /> History
                </Link>
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onAdjust(product)}>
                <SlidersHorizontal strokeWidth={1.75} /> Adjust
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onReceive(product)}>
                <PackagePlus strokeWidth={1.75} /> Receive
              </Button>
              <Button size="sm" onClick={() => onEdit(product)}>
                <Pencil strokeWidth={1.75} /> Edit
              </Button>
            </>
          )
        }
      >
        {query.isPending && <DrawerSkeleton />}
        {query.isError && (
          <div className="p-5">
            <Alert>{query.error.message}</Alert>
          </div>
        )}
        {product && (
          <>
            {product.deletedAt && (
              <div className="px-5 pt-4">
                <Alert tone="neutral" title={`Deleted on ${formatDate(product.deletedAt)}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>Hidden from the catalogue and POS. Past sales still show it.</span>
                    {isAdmin && (
                      <Button size="sm" loading={restoring} onClick={() => onRestore(product)}>
                        Restore
                      </Button>
                    )}
                  </div>
                </Alert>
              </div>
            )}

            <div
              className={cn(
                'm-5 grid divide-x divide-border rounded-lg border border-border',
                isAdmin ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2',
              )}
            >
              <Stat
                label="In stock"
                tone={
                  product.stockStatus === 'out'
                    ? 'text-danger'
                    : product.stockStatus === 'low'
                      ? 'text-warning'
                      : undefined
                }
              >
                {product.stock}
              </Stat>
              <Stat label="Price">{format(product.sellingPrice)}</Stat>
              {isAdmin && <Stat label="Cost">{format(product.buyingPrice)}</Stat>}
              {isAdmin && (
                <Stat label="Margin" tone={product.marginPercent <= 0 ? 'text-warning' : undefined}>
                  {formatPercent(product.marginPercent)}
                </Stat>
              )}
            </div>

            <Tabs defaultValue="details" className="px-5 pb-5">
              <TabsList>
                <TabsTrigger value="details">Details</TabsTrigger>
                <TabsTrigger value="prices">Price history</TabsTrigger>
                <TabsTrigger value="movements">Stock movements</TabsTrigger>
                <TabsTrigger value="sales">Sales</TabsTrigger>
              </TabsList>

              <TabsContent value="details" className="pt-2">
                <dl className="divide-y divide-border">
                  <DetailRow label="Status">
                    <span className="flex flex-wrap items-center gap-1.5">
                      {product.active ? (
                        <Badge tone="accent">Active</Badge>
                      ) : (
                        <Badge>Inactive</Badge>
                      )}
                      <Badge
                        tone={
                          product.stockStatus === 'out'
                            ? 'danger'
                            : product.stockStatus === 'low'
                              ? 'warning'
                              : 'outline'
                        }
                      >
                        {STOCK_LABELS[product.stockStatus]}
                      </Badge>
                    </span>
                  </DetailRow>
                  <DetailRow label="Category">{product.category?.name ?? '—'}</DetailRow>
                  <DetailRow label="Brand">{product.brand || '—'}</DetailRow>
                  <DetailRow label="SKU">
                    <span className="font-mono">{product.sku}</span>
                  </DetailRow>
                  <DetailRow label="Barcode">
                    {product.barcode ? <span className="font-mono">{product.barcode}</span> : '—'}
                  </DetailRow>
                  <DetailRow label="Reorder level">
                    <span className="tabular-nums">{product.reorderLevel}</span>
                  </DetailRow>
                  <DetailRow label="Added">{formatDateTime(product.createdAt)}</DetailRow>
                  <DetailRow label="Last changed">{formatDateTime(product.updatedAt)}</DetailRow>
                </dl>
              </TabsContent>

              <TabsContent value="prices" className="pt-1">
                <PriceHistory productId={product.id} isAdmin={isAdmin} />
              </TabsContent>

              <TabsContent value="movements" className="pt-1">
                <ProductMovements productId={product.id} />
              </TabsContent>

              <TabsContent value="sales" className="pt-1">
                <ProductSales productId={product.id} isAdmin={isAdmin} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
