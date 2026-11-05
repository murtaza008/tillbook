import { useQuery } from '@tanstack/react-query';
import { CircleCheck, PackagePlus } from 'lucide-react';
import { Link, useOutletContext } from 'react-router';
import { Button } from '@/components/ui/Button';
import { CellActions, DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { StockCell } from '@/features/products/StockBadge';
import { lowStockQuery } from '@/features/stock/api';

export default function LowStockPage() {
  const actions = useOutletContext();
  const low = useQuery(lowStockQuery);
  const rows = low.data ?? [];

  const columns = [
    {
      accessorKey: 'name',
      header: 'Product',
      cell: ({ row }) => (
        <Link
          to={`/products?product=${row.original.id}`}
          className="flex min-w-0 flex-col hover:underline"
        >
          <span className="truncate font-medium">{row.original.name}</span>
          <span className="font-mono text-xs text-fg-muted">{row.original.sku}</span>
        </Link>
      ),
    },
    {
      id: 'category',
      header: 'Category',
      cell: ({ row }) => <span className="text-fg-secondary">{row.original.category?.name}</span>,
    },
    {
      accessorKey: 'stock',
      header: 'In stock',
      meta: { align: 'right' },
      cell: ({ row }) => <StockCell stock={row.original.stock} status={row.original.stockStatus} />,
    },
    {
      accessorKey: 'reorderLevel',
      header: 'Reorder level',
      meta: { align: 'right', numeric: true, className: 'text-fg-secondary' },
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      meta: { align: 'right' },
      cell: ({ row }) => (
        <CellActions>
          <Button size="sm" onClick={() => actions.openReceive([row.original])}>
            Receive
          </Button>
        </CellActions>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-fg-secondary">
            {rows.length} product{rows.length === 1 ? ' is' : 's are'} at or below the reorder
            level.
          </p>
          <Button onClick={() => actions.openReceive(rows.slice(0, 50))}>
            <PackagePlus strokeWidth={1.75} /> Receive all{rows.length > 50 ? ' (first 50)' : ''}
          </Button>
        </div>
      )}
      <DataTable
        label="Low stock"
        columns={columns}
        data={low.data}
        isLoading={low.isPending}
        isFetching={low.isFetching}
        empty={
          <EmptyState
            icon={CircleCheck}
            title="Nothing is low on stock"
            description="Products show up here when they reach their reorder level."
          />
        }
      />
    </div>
  );
}
