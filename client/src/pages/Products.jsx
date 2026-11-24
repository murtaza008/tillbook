import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Ellipsis,
  Eye,
  FolderTree,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Page } from '@/components/layout/Page';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CellActions, DataTable } from '@/components/ui/DataTable';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
import { toast } from '@/components/ui/Toast';
import {
  categoriesQuery,
  productsListQuery,
  useDeleteProduct,
  useRestoreProduct,
} from '@/features/products/api';
import { CategoriesDialog } from '@/features/products/CategoriesDialog';
import { ProductDrawer } from '@/features/products/ProductDrawer';
import { ProductFormDialog } from '@/features/products/ProductFormDialog';
import { StockCell } from '@/features/products/StockBadge';
import { AdjustStockDialog } from '@/features/stock/AdjustStockDialog';
import { ReceiveStockDialog } from '@/features/stock/ReceiveStockDialog';
import { useIsAdmin } from '@/hooks/useCurrentUser';
import { toApiQuery, useListParams } from '@/hooks/useListParams';
import { Preview, ProductPreview } from '@/features/previews/Previews';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { formatPercent } from '@/lib/format';

const STOCK_FILTER = [
  { value: 'all', label: 'Any stock' },
  { value: 'in', label: 'In stock' },
  { value: 'low', label: 'Low stock' },
  { value: 'out', label: 'Out of stock' },
];

const ALL = 'all';
const fromSelect = (value) => (value === ALL ? '' : value);

export default function ProductsPage() {
  const isAdmin = useIsAdmin();
  const { format } = useMoney();
  const [params, setParams] = useListParams({ sort: 'name', category: '', stock: '', status: '' });
  const [search, setSearch] = useSearchParams();
  const openId = search.get('product');

  const products = useQuery(productsListQuery(toApiQuery(params)));
  const categories = useQuery(categoriesQuery);
  const remove = useDeleteProduct();
  const restore = useRestoreProduct();

  const [editing, setEditing] = useState(null); // product | 'new' | null
  const [deleting, setDeleting] = useState(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [receiving, setReceiving] = useState(null); // products[] | null
  const [adjusting, setAdjusting] = useState(null); // product | null

  const openProduct = (id) =>
    setSearch((prev) => {
      const next = new URLSearchParams(prev);
      next.set('product', id);
      return next;
    });
  const closeProduct = () =>
    setSearch(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('product');
        return next;
      },
      { replace: true },
    );

  const restoreProduct = (product) =>
    restore.mutate(product.id, {
      onSuccess: () => toast.success('Product restored', { description: product.name }),
      onError: (err) => toast.error(err.message),
    });

  const confirmDelete = () => {
    const product = deleting;
    remove.mutate(product, {
      onSuccess: () => {
        setDeleting(null);
        if (openId === product.id) closeProduct();
        toast('Product deleted', {
          description: product.name,
          action: { label: 'Undo', onClick: () => restoreProduct(product) },
        });
      },
      onError: (err) => {
        setDeleting(null);
        toast.error(err.message);
      },
    });
  };

  const columns = [
    {
      accessorKey: 'name',
      header: 'Product',
      enableSorting: true,
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="flex min-w-0 flex-col">
            <span className="flex items-center gap-1.5">
              <Preview content={<ProductPreview product={p} />}>
                <span className={cn('truncate font-medium', !p.active && 'text-fg-muted')}>
                  {p.name}
                </span>
              </Preview>
              {!p.active && <Badge>Inactive</Badge>}
              {p.deletedAt && <Badge tone="danger">Deleted</Badge>}
            </span>
            <span className="truncate text-sm text-fg-muted">
              <span className="font-mono">{p.sku}</span>
              {p.brand && ` · ${p.brand}`}
            </span>
          </div>
        );
      },
    },
    {
      id: 'category',
      header: 'Category',
      cell: ({ row }) => (
        <span className="text-fg-secondary">{row.original.category?.name ?? '—'}</span>
      ),
    },
    {
      accessorKey: 'stock',
      header: 'Stock',
      enableSorting: true,
      meta: { align: 'right', sortDescFirst: false },
      cell: ({ row }) => <StockCell stock={row.original.stock} status={row.original.stockStatus} />,
    },
    {
      accessorKey: 'sellingPrice',
      header: 'Price',
      enableSorting: true,
      meta: { align: 'right', numeric: true },
      cell: ({ getValue }) => format(getValue()),
    },
    ...(isAdmin
      ? [
          {
            accessorKey: 'buyingPrice',
            header: 'Cost',
            enableSorting: true,
            meta: { align: 'right', numeric: true },
            cell: ({ getValue }) => <span className="text-fg-secondary">{format(getValue())}</span>,
          },
          {
            accessorKey: 'marginPercent',
            header: 'Margin',
            meta: { align: 'right', numeric: true },
            cell: ({ getValue }) => (
              <span className={cn(getValue() <= 0 ? 'text-warning' : 'text-fg-secondary')}>
                {formatPercent(getValue())}
              </span>
            ),
          },
        ]
      : []),
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      meta: { align: 'right', className: 'w-12' },
      cell: ({ row }) => {
        const p = row.original;
        return (
          <CellActions>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${p.name}`}>
                  <Ellipsis strokeWidth={1.75} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => openProduct(p.id)}>
                  <Eye strokeWidth={1.75} /> View details
                </DropdownMenuItem>
                {isAdmin && !p.deletedAt && (
                  <>
                    <DropdownMenuItem onSelect={() => setEditing(p)}>
                      <Pencil strokeWidth={1.75} /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setReceiving([p])}>
                      <PackagePlus strokeWidth={1.75} /> Receive stock
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setAdjusting(p)}>
                      <SlidersHorizontal strokeWidth={1.75} /> Adjust stock
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem tone="danger" onSelect={() => setDeleting(p)}>
                      <Trash2 strokeWidth={1.75} /> Delete
                    </DropdownMenuItem>
                  </>
                )}
                {isAdmin && p.deletedAt && (
                  <DropdownMenuItem onSelect={() => restoreProduct(p)}>Restore</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </CellActions>
        );
      },
    },
  ];

  const statusOptions = [
    { value: ALL, label: 'Any status' },
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
    ...(isAdmin ? [{ value: 'deleted', label: 'Deleted' }] : []),
  ];
  const categoryOptions = [
    { value: ALL, label: 'All categories' },
    ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.name })),
  ];
  const filtered = Boolean(params.q || params.category || params.stock || params.status);

  return (
    <Page>
      <PageHeader
        title="Products"
        description={
          isAdmin
            ? 'Your catalogue with prices, cost and stock levels.'
            : 'Your catalogue with prices and stock levels.'
        }
        actions={
          isAdmin && (
            <>
              <Button onClick={() => setCategoriesOpen(true)}>
                <FolderTree strokeWidth={1.75} /> Categories
              </Button>
              <Button asChild>
                <Link to="/products/import">
                  <Upload strokeWidth={1.75} /> Import
                </Link>
              </Button>
              <Button variant="primary" onClick={() => setEditing('new')}>
                <Plus strokeWidth={1.75} /> Add product
              </Button>
            </>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput
          value={params.q}
          onChange={(q) => setParams({ q })}
          placeholder="Name, SKU, barcode or brand"
          aria-label="Search products"
          className="max-w-80"
        />
        <Select
          aria-label="Filter by category"
          className="w-44"
          value={params.category || ALL}
          onValueChange={(v) => setParams({ category: fromSelect(v) })}
          options={categoryOptions}
        />
        <Select
          aria-label="Filter by stock"
          className="w-36"
          value={params.stock || ALL}
          onValueChange={(v) => setParams({ stock: fromSelect(v) })}
          options={STOCK_FILTER}
        />
        <Select
          aria-label="Filter by status"
          className="w-36"
          value={params.status || ALL}
          onValueChange={(v) => setParams({ status: fromSelect(v) })}
          options={statusOptions}
        />
        {filtered && (
          <Button
            variant="ghost"
            onClick={() => setParams({ q: '', category: '', stock: '', status: '' })}
          >
            Clear filters
          </Button>
        )}
      </div>

      <DataTable
        label="Products"
        columns={columns}
        data={products.data?.data}
        total={products.data?.total}
        page={params.page}
        limit={params.limit}
        sort={params.sort}
        onSortChange={(sort) => setParams({ sort })}
        onPageChange={(page) => setParams({ page })}
        isLoading={products.isPending}
        isFetching={products.isFetching}
        onRowClick={(p) => openProduct(p.id)}
        rowLabel={(p) => `View ${p.name}`}
        empty={
          products.isError ? (
            <EmptyState
              icon={Package}
              title="Products could not be loaded"
              description={products.error.message}
              action={<Button onClick={() => products.refetch()}>Try again</Button>}
            />
          ) : filtered ? (
            <EmptyState
              icon={Package}
              title="No products match these filters"
              action={
                <Button onClick={() => setParams({ q: '', category: '', stock: '', status: '' })}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={Package}
              title="No products yet"
              description={
                isAdmin
                  ? 'Add the items you sell, one by one or from your Excel sheet.'
                  : 'An admin needs to add products before you can sell.'
              }
              action={
                isAdmin && (
                  <Button variant="primary" onClick={() => setEditing('new')}>
                    Add product
                  </Button>
                )
              }
            />
          )
        }
      />

      <ProductDrawer
        productId={openId}
        onOpenChange={(open) => !open && closeProduct()}
        onEdit={(p) => setEditing(p)}
        onReceive={(p) => setReceiving([p])}
        onAdjust={(p) => setAdjusting(p)}
        onRestore={restoreProduct}
        restoring={restore.isPending}
      />

      {isAdmin && (
        <>
          <ProductFormDialog
            open={editing !== null}
            onOpenChange={(open) => !open && setEditing(null)}
            product={editing === 'new' ? null : editing}
            onManageCategories={() => setCategoriesOpen(true)}
          />
          <CategoriesDialog open={categoriesOpen} onOpenChange={setCategoriesOpen} />
          <ReceiveStockDialog
            open={receiving !== null}
            onOpenChange={(open) => !open && setReceiving(null)}
            products={receiving ?? []}
          />
          <AdjustStockDialog
            open={adjusting !== null}
            onOpenChange={(open) => !open && setAdjusting(null)}
            product={adjusting}
          />
          <ConfirmDialog
            open={deleting !== null}
            onOpenChange={(open) => !open && setDeleting(null)}
            title={deleting ? `Delete “${deleting.name}”?` : ''}
            description="It disappears from the catalogue and POS. Past sales and reports keep it, and you can undo this."
            confirmLabel="Delete product"
            loading={remove.isPending}
            onConfirm={confirmDelete}
          />
        </>
      )}
    </Page>
  );
}
