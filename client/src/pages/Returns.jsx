import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Undo2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { PAYMENT_METHOD_LABELS, RETURN_REASONS } from '@tillbook/shared/constants';
import { Page } from '@/components/layout/Page';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { DateRangeFilter } from '@/components/ui/DateRangeFilter';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { returnsListQuery } from '@/features/sales/api';
import { FindInvoiceDialog } from '@/features/sales/FindInvoiceDialog';
import { toApiQuery, useListParams } from '@/hooks/useListParams';
import { Preview, ReturnPreview } from '@/features/previews/Previews';
import { useMoney } from '@/hooks/useMoney';
import { rangeToInstants } from '@/lib/dates';
import { formatDateTime } from '@/lib/format';

const ALL = 'all';
const fromSelect = (value) => (value === ALL ? '' : value);
const METHOD_OPTIONS = [
  { value: ALL, label: 'Any refund method' },
  ...Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({ value, label })),
];
const REASON_OPTIONS = [
  { value: ALL, label: 'Any reason' },
  ...Object.entries(RETURN_REASONS).map(([value, label]) => ({ value, label })),
];

export default function ReturnsPage() {
  const navigate = useNavigate();
  const { format } = useMoney();
  const [findOpen, setFindOpen] = useState(false);
  const [params, setParams] = useListParams({
    sort: '-createdAt',
    range: '',
    from: '',
    to: '',
    refundMethod: '',
    reason: '',
  });
  const { range, from, to, ...rest } = params;
  const returns = useQuery(
    returnsListQuery(toApiQuery({ ...rest, ...rangeToInstants({ range, from, to }) })),
  );
  const summary = returns.data?.summary;

  const columns = [
    {
      accessorKey: 'number',
      header: 'Return',
      cell: ({ row }) => (
        <Preview content={<ReturnPreview ret={row.original} />}>
          <span className="font-mono font-medium whitespace-nowrap">{row.original.number}</span>
        </Preview>
      ),
    },
    {
      accessorKey: 'createdAt',
      header: 'Date',
      enableSorting: true,
      meta: { sortDescFirst: true, className: 'whitespace-nowrap text-fg-secondary' },
      cell: ({ getValue }) => <time dateTime={getValue()}>{formatDateTime(getValue())}</time>,
    },
    {
      id: 'invoice',
      header: 'Invoice',
      cell: ({ row }) => (
        <Link
          to={`/sales/${row.original.sale.id}`}
          onClick={(e) => e.stopPropagation()}
          className="font-mono whitespace-nowrap text-accent hover:underline"
        >
          {row.original.sale.invoiceNo}
        </Link>
      ),
    },
    {
      id: 'customer',
      header: 'Customer',
      cell: ({ row }) =>
        row.original.customer ? (
          row.original.customer.name
        ) : (
          <span className="text-fg-muted">Walk-in</span>
        ),
    },
    { accessorKey: 'itemCount', header: 'Items', meta: { align: 'right', numeric: true } },
    {
      accessorKey: 'reason',
      header: 'Reason',
      meta: { className: 'text-fg-secondary whitespace-nowrap' },
      cell: ({ getValue }) => RETURN_REASONS[getValue()],
    },
    {
      accessorKey: 'refundMethod',
      header: 'Refunded by',
      meta: { className: 'text-fg-secondary whitespace-nowrap' },
      cell: ({ getValue }) => PAYMENT_METHOD_LABELS[getValue()],
    },
    {
      id: 'user',
      header: 'Processed by',
      meta: { className: 'text-fg-secondary whitespace-nowrap' },
      cell: ({ row }) => row.original.user.name,
    },
    {
      accessorKey: 'totalRefund',
      header: 'Refund',
      enableSorting: true,
      meta: { align: 'right', numeric: true, sortDescFirst: true },
      cell: ({ getValue }) => <span className="font-medium">{format(getValue())}</span>,
    },
  ];

  const filtered = Boolean(params.q || params.range || params.refundMethod || params.reason);
  const clear = () =>
    setParams({ q: '', range: '', from: '', to: '', refundMethod: '', reason: '' });

  return (
    <Page>
      <PageHeader
        title="Returns"
        description="Goods brought back, the invoice they came from and the refund given."
        actions={
          <Button variant="primary" onClick={() => setFindOpen(true)}>
            <Undo2 strokeWidth={1.75} />
            New return
          </Button>
        }
      />

      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 divide-x divide-border rounded-lg border border-border bg-surface sm:w-fit sm:min-w-96">
          {[
            ['Returns', summary?.count, (n) => n.toLocaleString('en-US')],
            ['Refunded', summary?.totalRefund, format],
          ].map(([label, value, fmt]) => (
            <div key={label} className="flex flex-col gap-0.5 px-4 py-3">
              <dt className="text-sm text-fg-muted">{label}</dt>
              <dd className="text-lg font-semibold tabular-nums">
                {value === undefined || value === null ? (
                  <Skeleton className="mt-1 h-5 w-20" />
                ) : (
                  <AnimatedNumber value={value} format={fmt} />
                )}
              </dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={params.q}
            onChange={(q) => setParams({ q })}
            placeholder="Return, invoice or customer"
            aria-label="Search returns"
          />
          <DateRangeFilter value={params} onChange={setParams} />
          <Select
            aria-label="Filter by refund method"
            className="w-44"
            value={params.refundMethod || ALL}
            onValueChange={(v) => setParams({ refundMethod: fromSelect(v) })}
            options={METHOD_OPTIONS}
          />
          <Select
            aria-label="Filter by reason"
            className="w-44"
            value={params.reason || ALL}
            onValueChange={(v) => setParams({ reason: fromSelect(v) })}
            options={REASON_OPTIONS}
          />
          {filtered && (
            <Button variant="ghost" onClick={clear}>
              Clear filters
            </Button>
          )}
        </div>

        <DataTable
          label="Returns"
          columns={columns}
          data={returns.data?.data}
          total={returns.data?.total}
          page={params.page}
          limit={params.limit}
          sort={params.sort}
          onSortChange={(sort) => setParams({ sort })}
          onPageChange={(page) => setParams({ page })}
          isLoading={returns.isPending}
          isFetching={returns.isFetching}
          onRowClick={(ret) => navigate(`/sales/${ret.sale.id}`)}
          rowLabel={(ret) => `Open ${ret.sale.invoiceNo} for ${ret.number}`}
          empty={
            returns.isError ? (
              <EmptyState
                icon={Undo2}
                title="Returns could not be loaded"
                description={returns.error.message}
                action={<Button onClick={() => returns.refetch()}>Try again</Button>}
              />
            ) : filtered ? (
              <EmptyState
                icon={Undo2}
                title="No returns match these filters"
                action={<Button onClick={clear}>Clear filters</Button>}
              />
            ) : (
              <EmptyState
                icon={Undo2}
                title="No returns yet"
                description="Returns are made from an invoice. Find it by the number on the receipt."
                action={
                  <Button variant="primary" onClick={() => setFindOpen(true)}>
                    New return
                  </Button>
                }
              />
            )
          }
        />
      </div>

      <FindInvoiceDialog open={findOpen} onOpenChange={setFindOpen} />
    </Page>
  );
}
