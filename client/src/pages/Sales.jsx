import { useQuery } from '@tanstack/react-query';
import { ReceiptText } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { PAYMENT_METHOD_LABELS, SALE_STATUS_LABELS } from '@tillbook/shared/constants';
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
import { saleCashiersQuery, salesListQuery } from '@/features/sales/api';
import { SaleStatusBadge } from '@/features/sales/SaleStatusBadge';
import { useIsAdmin } from '@/hooks/useCurrentUser';
import { toApiQuery, useListParams } from '@/hooks/useListParams';
import { Preview, SalePreview } from '@/features/previews/Previews';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { rangeToInstants } from '@/lib/dates';
import { formatDateTime } from '@/lib/format';

const ALL = 'all';
const fromSelect = (value) => (value === ALL ? '' : value);
const PAYMENT_OPTIONS = [
  { value: ALL, label: 'Any payment' },
  ...Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({ value, label })),
];
const STATUS_OPTIONS = [
  { value: ALL, label: 'Any status' },
  ...Object.entries(SALE_STATUS_LABELS).map(([value, label]) => ({ value, label })),
];

function Summary({ summary, isAdmin, loading }) {
  const { format } = useMoney();
  const count = (n) => n.toLocaleString('en-US');
  const items = [
    ['Sales', summary?.count, count],
    ['Takings', summary?.total, format],
    ['Refunds', summary?.refunded, format],
    ['Net sales', summary && summary.total - summary.refunded, format],
    ...(isAdmin ? [['Profit', summary?.profit, format]] : []),
  ];
  return (
    <dl
      className={cn(
        'grid grid-cols-2 divide-border rounded-lg border border-border bg-surface max-sm:divide-y sm:divide-x',
        isAdmin ? 'sm:grid-cols-5' : 'sm:grid-cols-4',
      )}
      aria-busy={loading || undefined}
    >
      {items.map(([label, value, fmt]) => (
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
  );
}

export default function SalesPage() {
  const isAdmin = useIsAdmin();
  const navigate = useNavigate();
  const { format } = useMoney();
  const [params, setParams] = useListParams({
    sort: '-createdAt',
    range: '',
    from: '',
    to: '',
    paymentMethod: '',
    cashier: '',
    status: '',
  });
  const { range, from, to, ...rest } = params;
  const sales = useQuery(
    salesListQuery(toApiQuery({ ...rest, ...rangeToInstants({ range, from, to }) })),
  );
  const cashiers = useQuery(saleCashiersQuery);

  const columns = [
    {
      accessorKey: 'invoiceNo',
      header: 'Invoice',
      cell: ({ row }) => (
        <Preview content={<SalePreview sale={row.original} />}>
          <span className="font-mono font-medium whitespace-nowrap">{row.original.invoiceNo}</span>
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
      id: 'customer',
      header: 'Customer',
      cell: ({ row }) =>
        row.original.customer ? (
          <span className="truncate">{row.original.customer.name}</span>
        ) : (
          <span className="text-fg-muted">Walk-in</span>
        ),
    },
    {
      id: 'cashier',
      header: 'Cashier',
      meta: { className: 'text-fg-secondary whitespace-nowrap' },
      cell: ({ row }) => row.original.cashier.name,
    },
    { accessorKey: 'itemCount', header: 'Items', meta: { align: 'right', numeric: true } },
    {
      accessorKey: 'paymentMethod',
      header: 'Payment',
      meta: { className: 'text-fg-secondary whitespace-nowrap' },
      cell: ({ getValue }) => PAYMENT_METHOD_LABELS[getValue()],
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <span className="flex items-center gap-2 whitespace-nowrap">
          <SaleStatusBadge status={row.original.status} />
          {row.original.refundedTotal > 0 && (
            <span className="text-xs text-fg-muted tabular-nums">
              {format(-row.original.refundedTotal)}
            </span>
          )}
        </span>
      ),
    },
    {
      accessorKey: 'total',
      header: 'Total',
      enableSorting: true,
      meta: { align: 'right', numeric: true, sortDescFirst: true },
      cell: ({ getValue }) => <span className="font-medium">{format(getValue())}</span>,
    },
    ...(isAdmin
      ? [
          {
            accessorKey: 'profit',
            header: 'Profit',
            meta: { align: 'right', numeric: true },
            cell: ({ getValue }) => (
              <span className={cn(getValue() < 0 ? 'text-danger' : 'text-fg-secondary')}>
                {format(getValue())}
              </span>
            ),
          },
        ]
      : []),
  ];

  const cashierOptions = [
    { value: ALL, label: 'Any cashier' },
    ...(cashiers.data ?? []).map((c) => ({ value: c.id, label: c.name })),
  ];
  const filtered = Boolean(
    params.q || params.range || params.paymentMethod || params.cashier || params.status,
  );
  const clear = () =>
    setParams({ q: '', range: '', from: '', to: '', paymentMethod: '', cashier: '', status: '' });

  return (
    <Page>
      <PageHeader
        title="Sales"
        description="Every invoice, with its payment, returns and totals."
        actions={
          <Button variant="primary" asChild>
            <Link to="/pos">New sale</Link>
          </Button>
        }
      />

      <div className="flex flex-col gap-4">
        <Summary summary={sales.data?.summary} isAdmin={isAdmin} loading={sales.isFetching} />

        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={params.q}
            onChange={(q) => setParams({ q })}
            placeholder="Invoice number or customer"
            aria-label="Search sales"
          />
          <DateRangeFilter value={params} onChange={setParams} />
          <Select
            aria-label="Filter by payment method"
            className="w-36"
            value={params.paymentMethod || ALL}
            onValueChange={(v) => setParams({ paymentMethod: fromSelect(v) })}
            options={PAYMENT_OPTIONS}
          />
          <Select
            aria-label="Filter by cashier"
            className="w-40"
            value={params.cashier || ALL}
            onValueChange={(v) => setParams({ cashier: fromSelect(v) })}
            options={cashierOptions}
          />
          <Select
            aria-label="Filter by status"
            className="w-36"
            value={params.status || ALL}
            onValueChange={(v) => setParams({ status: fromSelect(v) })}
            options={STATUS_OPTIONS}
          />
          {filtered && (
            <Button variant="ghost" onClick={clear}>
              Clear filters
            </Button>
          )}
        </div>

        <DataTable
          label="Sales"
          columns={columns}
          data={sales.data?.data}
          total={sales.data?.total}
          page={params.page}
          limit={params.limit}
          sort={params.sort}
          onSortChange={(sort) => setParams({ sort })}
          onPageChange={(page) => setParams({ page })}
          isLoading={sales.isPending}
          isFetching={sales.isFetching}
          onRowClick={(sale) => navigate(`/sales/${sale.id}`)}
          rowLabel={(sale) => `Open ${sale.invoiceNo}`}
          empty={
            sales.isError ? (
              <EmptyState
                icon={ReceiptText}
                title="Sales could not be loaded"
                description={sales.error.message}
                action={<Button onClick={() => sales.refetch()}>Try again</Button>}
              />
            ) : filtered ? (
              <EmptyState
                icon={ReceiptText}
                title="No sales match these filters"
                action={<Button onClick={clear}>Clear filters</Button>}
              />
            ) : (
              <EmptyState
                icon={ReceiptText}
                title="No sales yet"
                description="Sales made at the till appear here."
                action={
                  <Button variant="primary" asChild>
                    <Link to="/pos">Open POS</Link>
                  </Button>
                }
              />
            )
          }
        />
      </div>
    </Page>
  );
}
