import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, X } from 'lucide-react';
import { Link, useOutletContext } from 'react-router';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { inputBase } from '@/components/ui/Input';
import { ProductCombobox } from '@/components/ui/ProductCombobox';
import { Select } from '@/components/ui/Select';
import { productQuery } from '@/features/products/api';
import { MOVEMENT_TYPE_LABELS } from '@/features/stock/constants';
import { MovementReference, MovementType, QuantityChange } from '@/features/stock/MovementCells';
import { movementsQuery } from '@/features/stock/api';
import { usersListQuery } from '@/features/users/api';
import { toApiQuery, useListParams } from '@/hooks/useListParams';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';

const ALL = 'all';
const TYPE_OPTIONS = [
  { value: ALL, label: 'All types' },
  ...Object.entries(MOVEMENT_TYPE_LABELS).map(([value, label]) => ({ value, label })),
];

function ProductFilter({ productId, onChange }) {
  const product = useQuery(productQuery(productId));
  if (!productId) {
    return (
      <ProductCombobox
        onSelect={(p) => onChange(p.id)}
        placeholder="Filter by product"
        aria-label="Filter by product"
        className="w-72"
      />
    );
  }
  return (
    <span className="inline-flex h-8 max-w-72 items-center gap-1.5 rounded-md border border-accent/40 bg-accent-tint pr-1 pl-2.5 text-accent">
      <span className="truncate">{product.data?.name ?? 'Product'}</span>
      <button
        type="button"
        onClick={() => onChange('')}
        aria-label="Clear product filter"
        className="grid size-6 place-items-center rounded-sm hover:bg-accent/10"
      >
        <X size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </span>
  );
}

export default function MovementsPage() {
  const actions = useOutletContext();
  const { format } = useMoney();
  const [params, setParams] = useListParams({
    sort: '-createdAt',
    limit: 50,
    product: '',
    type: '',
    user: '',
    from: '',
    to: '',
  });
  const movements = useQuery(movementsQuery(toApiQuery(params)));
  const users = useQuery(usersListQuery({ limit: 100, sort: 'name' }));

  const columns = [
    {
      accessorKey: 'createdAt',
      header: 'When',
      enableSorting: true,
      meta: { sortDescFirst: true, className: 'whitespace-nowrap text-fg-secondary' },
      cell: ({ getValue }) => <time dateTime={getValue()}>{formatDateTime(getValue())}</time>,
    },
    {
      id: 'product',
      header: 'Product',
      cell: ({ row }) => {
        const p = row.original.product;
        return (
          <Link to={`/products?product=${p.id}`} className="flex min-w-0 flex-col hover:underline">
            <span className="truncate">{p.name ?? 'Deleted product'}</span>
            <span className="truncate font-mono text-xs text-fg-muted">{p.sku}</span>
          </Link>
        );
      },
    },
    {
      accessorKey: 'type',
      header: 'Type',
      cell: ({ getValue }) => <MovementType type={getValue()} />,
    },
    {
      accessorKey: 'quantity',
      header: 'Change',
      meta: { align: 'right' },
      cell: ({ getValue }) => <QuantityChange quantity={getValue()} />,
    },
    {
      accessorKey: 'balanceAfter',
      header: 'Balance',
      meta: { align: 'right', numeric: true },
    },
    {
      accessorKey: 'unitCost',
      header: 'Unit cost',
      meta: { align: 'right', numeric: true },
      cell: ({ getValue }) => (
        <span className="text-fg-secondary">{getValue() == null ? '—' : format(getValue())}</span>
      ),
    },
    {
      id: 'reference',
      header: 'Reference',
      cell: ({ row }) => <MovementReference movement={row.original} />,
    },
    {
      accessorKey: 'userName',
      header: 'By',
      meta: { className: 'text-fg-secondary whitespace-nowrap' },
    },
  ];

  const userOptions = [
    { value: ALL, label: 'Anyone' },
    ...(users.data?.data ?? []).map((u) => ({ value: u.id, label: u.name })),
  ];
  const filtered = Boolean(
    params.product || params.type || params.user || params.from || params.to,
  );
  const clear = () => setParams({ product: '', type: '', user: '', from: '', to: '' });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <ProductFilter productId={params.product} onChange={(product) => setParams({ product })} />
        <Select
          aria-label="Filter by type"
          className="w-36"
          value={params.type || ALL}
          onValueChange={(v) => setParams({ type: v === ALL ? '' : v })}
          options={TYPE_OPTIONS}
        />
        <Select
          aria-label="Filter by user"
          className="w-40"
          value={params.user || ALL}
          onValueChange={(v) => setParams({ user: v === ALL ? '' : v })}
          options={userOptions}
        />
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            aria-label="From date"
            value={params.from}
            max={params.to || undefined}
            onChange={(e) => setParams({ from: e.target.value })}
            className={cn(inputBase, 'w-36 tabular-nums')}
          />
          <span className="text-fg-muted" aria-hidden="true">
            –
          </span>
          <input
            type="date"
            aria-label="To date"
            value={params.to}
            min={params.from || undefined}
            onChange={(e) => setParams({ to: e.target.value })}
            className={cn(inputBase, 'w-36 tabular-nums')}
          />
        </div>
        {filtered && (
          <Button variant="ghost" onClick={clear}>
            Clear filters
          </Button>
        )}
      </div>

      <DataTable
        label="Stock movements"
        columns={columns}
        data={movements.data?.data}
        total={movements.data?.total}
        page={params.page}
        limit={params.limit}
        sort={params.sort}
        onSortChange={(sort) => setParams({ sort })}
        onPageChange={(page) => setParams({ page })}
        isLoading={movements.isPending}
        isFetching={movements.isFetching}
        empty={
          movements.isError ? (
            <EmptyState
              icon={ArrowLeftRight}
              title="Movements could not be loaded"
              description={movements.error.message}
              action={<Button onClick={() => movements.refetch()}>Try again</Button>}
            />
          ) : filtered ? (
            <EmptyState
              icon={ArrowLeftRight}
              title="No movements match these filters"
              action={<Button onClick={clear}>Clear filters</Button>}
            />
          ) : (
            <EmptyState
              icon={ArrowLeftRight}
              title="No stock movements yet"
              description="Receive your first delivery and it will show up here."
              action={
                <Button variant="primary" onClick={() => actions.openReceive()}>
                  Receive stock
                </Button>
              }
            />
          )
        }
      />
    </div>
  );
}
