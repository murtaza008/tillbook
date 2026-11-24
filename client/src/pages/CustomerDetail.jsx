import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Mail, Pencil, Phone, ReceiptText, ScanBarcode, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { PAYMENT_METHOD_LABELS } from '@tillbook/shared/constants';
import { Page } from '@/components/layout/Page';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton, SkeletonText } from '@/components/ui/Skeleton';
import { toast } from '@/components/ui/Toast';
import { customerQuery, useDeleteCustomer, useRestoreCustomer } from '@/features/customers/api';
import { CustomerFormDialog } from '@/features/customers/CustomerFormDialog';
import { setCustomer } from '@/features/pos/cart';
import { getCartStore } from '@/features/pos/cart-store';
import { salesListQuery } from '@/features/sales/api';
import { SaleStatusBadge } from '@/features/sales/SaleStatusBadge';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { toApiQuery, useListParams } from '@/hooks/useListParams';
import { useMoney } from '@/hooks/useMoney';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime, formatRelative } from '@/lib/format';
import { PageTitle } from '@/components/ui/PageTitle';

function Stat({ label, children, sub }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{children}</dd>
      {sub && <dd className="text-xs text-fg-muted">{sub}</dd>}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <Page>
      <div className="flex flex-col gap-2 pb-5">
        <SkeletonText className="w-24" />
        <Skeleton className="h-8 w-64" />
      </div>
      <Skeleton className="mb-4 h-20 rounded-lg" />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Skeleton className="h-80 rounded-lg" />
        <Skeleton className="h-56 rounded-lg" />
      </div>
    </Page>
  );
}

function PurchaseHistory({ customerId }) {
  const navigate = useNavigate();
  const { format } = useMoney();
  const [params, setParams] = useListParams({ sort: '-createdAt', limit: 10 });
  const sales = useQuery(salesListQuery(toApiQuery({ ...params, customer: customerId })));

  const columns = [
    {
      accessorKey: 'invoiceNo',
      header: 'Invoice',
      cell: ({ getValue }) => (
        <span className="font-mono font-medium whitespace-nowrap">{getValue()}</span>
      ),
    },
    {
      accessorKey: 'createdAt',
      header: 'Date',
      enableSorting: true,
      meta: { sortDescFirst: true, className: 'whitespace-nowrap text-fg-secondary' },
      cell: ({ getValue }) => <time dateTime={getValue()}>{formatDateTime(getValue())}</time>,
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
      cell: ({ getValue }) => <SaleStatusBadge status={getValue()} />,
    },
    {
      accessorKey: 'total',
      header: 'Total',
      enableSorting: true,
      meta: { align: 'right', numeric: true, sortDescFirst: true },
      cell: ({ row }) => (
        <span className="flex flex-col items-end">
          <span className="font-medium">{format(row.original.total)}</span>
          {row.original.refundedTotal > 0 && (
            <span className="text-xs text-fg-muted">
              {format(-row.original.refundedTotal)} refunded
            </span>
          )}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      label="Purchase history"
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
        <EmptyState
          icon={ReceiptText}
          title="No purchases yet"
          description="Add this customer at checkout and their sales show up here."
        />
      }
    />
  );
}

/** One customer: what they spend, how often, what they buy, and every invoice. */
export default function CustomerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useCurrentUser();
  const isAdmin = user?.role === 'admin';
  const { format } = useMoney();
  const customer = useQuery(customerQuery(id));
  const remove = useDeleteCustomer();
  const restore = useRestoreCustomer();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (customer.isPending) return <DetailSkeleton />;
  if (customer.isError) {
    return (
      <Page>
        <Alert
          title={
            customer.error.status === 404
              ? 'Customer not found'
              : 'This customer couldn’t be loaded'
          }
        >
          {customer.error.status === 404 ? 'They may have been removed.' : customer.error.message}{' '}
          <Link to="/customers" className="underline">
            Back to customers
          </Link>
        </Alert>
      </Page>
    );
  }

  const c = customer.data;
  const deleted = Boolean(c.deletedAt);

  const startSale = () => {
    const store = getCartStore(user.id);
    store.set(setCustomer(store.get(), { id: c.id, name: c.name, phone: c.phone }));
    toast.success(`${c.name} is on the current sale`);
    navigate('/pos');
  };

  const confirmDelete = () =>
    remove.mutate(c, {
      onSuccess: () => {
        setDeleting(false);
        toast(`${c.name} deleted`, {
          description: 'Their past invoices keep their name.',
          action: { label: 'Undo', onClick: () => restore.mutate(c.id) },
        });
        navigate('/customers');
      },
      onError: (err) => toast.error(err.message),
    });

  return (
    <Page>
      <div className="flex flex-col gap-4 pb-5">
        <Link
          to="/customers"
          className="inline-flex w-fit items-center gap-1 text-sm text-fg-secondary hover:text-fg"
        >
          <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
          Customers
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-col gap-1">
            <PageTitle>{c.name}</PageTitle>
            <h1 className="flex items-center gap-3 text-xl font-semibold">
              <span className="truncate">{c.name}</span>
              {deleted && <Badge>Deleted</Badge>}
            </h1>
            <p className="text-fg-secondary">Customer since {formatDate(c.createdAt)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {deleted ? (
              isAdmin && (
                <Button
                  variant="primary"
                  loading={restore.isPending}
                  onClick={() =>
                    restore.mutate(c.id, {
                      onSuccess: () => toast.success(`${c.name} restored`),
                      onError: (err) => toast.error(err.message),
                    })
                  }
                >
                  Restore customer
                </Button>
              )
            ) : (
              <>
                {isAdmin && (
                  <Button variant="danger-ghost" onClick={() => setDeleting(true)}>
                    <Trash2 strokeWidth={1.75} />
                    Delete
                  </Button>
                )}
                <Button onClick={() => setEditing(true)}>
                  <Pencil strokeWidth={1.75} />
                  Edit
                </Button>
                <Button variant="primary" onClick={startSale}>
                  <ScanBarcode strokeWidth={1.75} />
                  Start a sale
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {deleted && (
        <Alert tone="neutral" className="mb-4" title={`Deleted on ${formatDate(c.deletedAt)}`}>
          Hidden from search and checkout. Their invoices are unchanged.
        </Alert>
      )}

      <dl
        className={cn(
          'mb-4 grid grid-cols-2 divide-border rounded-lg border border-border bg-surface max-sm:divide-y sm:divide-x',
          isAdmin ? 'sm:grid-cols-5' : 'sm:grid-cols-4',
        )}
      >
        <Stat
          label="Total spent"
          sub={c.summary.refunded ? `after ${format(c.summary.refunded)} refunded` : undefined}
        >
          <AnimatedNumber value={c.totalSpent} format={format} />
        </Stat>
        <Stat label="Visits" sub={`${c.summary.items} items bought`}>
          <AnimatedNumber value={c.visits} />
        </Stat>
        <Stat label="Average sale">{c.visits ? format(c.summary.averageSale) : '—'}</Stat>
        <Stat
          label="Last purchase"
          sub={c.lastPurchaseAt ? formatDate(c.lastPurchaseAt) : undefined}
        >
          {c.lastPurchaseAt ? formatRelative(c.lastPurchaseAt) : 'Never'}
        </Stat>
        {isAdmin && (
          <Stat label="Profit">
            <AnimatedNumber value={c.summary.profit} format={format} />
          </Stat>
        )}
      </dl>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="history-heading" className="flex min-w-0 flex-col gap-3">
          <h2 id="history-heading" className="text-md font-semibold">
            Purchase history
          </h2>
          <PurchaseHistory customerId={c.id} />
        </section>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="Contact" />
            <CardBody className="flex flex-col gap-3">
              {c.phone ? (
                <a href={`tel:${c.phone}`} className="flex items-center gap-2 hover:underline">
                  <Phone
                    size={15}
                    strokeWidth={1.75}
                    className="text-fg-muted"
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">{c.phone}</span>
                </a>
              ) : null}
              {c.email ? (
                <a href={`mailto:${c.email}`} className="flex items-center gap-2 hover:underline">
                  <Mail size={15} strokeWidth={1.75} className="text-fg-muted" aria-hidden="true" />
                  <span className="truncate">{c.email}</span>
                </a>
              ) : null}
              {!c.phone && !c.email && <p className="text-fg-muted">No phone or email saved.</p>}
              {c.notes && (
                <div className="flex flex-col gap-1 border-t border-border pt-3">
                  <span className="text-sm font-medium text-fg-secondary">Notes</span>
                  <p className="whitespace-pre-line">{c.notes}</p>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Buys most" />
            {c.topProducts.length === 0 ? (
              <CardBody className="text-fg-muted">Nothing yet.</CardBody>
            ) : (
              <ol className="divide-y divide-border">
                {c.topProducts.map((p) => (
                  <li
                    key={p.product}
                    className="flex items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <Link
                      to={`/products?product=${p.product}`}
                      className="flex min-w-0 flex-col hover:underline"
                    >
                      <span className="truncate">{p.name}</span>
                      <span className="font-mono text-xs text-fg-muted">{p.sku}</span>
                    </Link>
                    <span className="shrink-0 text-fg-secondary tabular-nums">× {p.quantity}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      <CustomerFormDialog open={editing} onOpenChange={setEditing} customer={c} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete “${c.name}”?`}
        description="They disappear from search and checkout. Their past invoices stay as they are."
        confirmLabel="Delete customer"
        loading={remove.isPending}
        onConfirm={confirmDelete}
      />
    </Page>
  );
}
