import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ellipsis, Eye, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useNavigate } from 'react-router';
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
  customersListQuery,
  useDeleteCustomer,
  useRestoreCustomer,
} from '@/features/customers/api';
import { CustomerFormDialog } from '@/features/customers/CustomerFormDialog';
import { useIsAdmin } from '@/hooks/useCurrentUser';
import { toApiQuery, useListParams } from '@/hooks/useListParams';
import { CustomerPreview, Initials, Preview } from '@/features/previews/Previews';
import { useMoney } from '@/hooks/useMoney';
import { formatDate, formatRelative } from '@/lib/format';

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active customers' },
  { value: 'deleted', label: 'Deleted' },
];

export default function CustomersPage() {
  const isAdmin = useIsAdmin();
  const navigate = useNavigate();
  const { format } = useMoney();
  const [params, setParams] = useListParams({ sort: 'name', status: '' });
  const customers = useQuery(customersListQuery(toApiQuery(params)));
  const remove = useDeleteCustomer();
  const restore = useRestoreCustomer();
  const [editing, setEditing] = useState(null); // customer | 'new' | null
  const [deleting, setDeleting] = useState(null);
  const showingDeleted = params.status === 'deleted';

  const confirmDelete = () => {
    const customer = deleting;
    remove.mutate(customer, {
      onSuccess: () => {
        setDeleting(null);
        toast(`${customer.name} deleted`, {
          description: 'Their past invoices keep their name.',
          action: { label: 'Undo', onClick: () => restore.mutate(customer.id) },
        });
      },
      onError: (err) => toast.error(err.message),
    });
  };

  const columns = [
    {
      accessorKey: 'name',
      header: 'Name',
      enableSorting: true,
      cell: ({ row }) => (
        <span className="flex items-center gap-2.5">
          <Initials name={row.original.name} />
          <Preview content={<CustomerPreview customer={row.original} />}>
            <span className="truncate font-medium">{row.original.name}</span>
          </Preview>
          {row.original.deletedAt && <Badge>Deleted</Badge>}
        </span>
      ),
    },
    {
      accessorKey: 'phone',
      header: 'Phone',
      meta: { className: 'whitespace-nowrap tabular-nums text-fg-secondary' },
      cell: ({ getValue }) => getValue() || <span className="text-fg-muted">—</span>,
    },
    {
      accessorKey: 'email',
      header: 'Email',
      meta: { className: 'text-fg-secondary' },
      cell: ({ getValue }) =>
        getValue() ? (
          <span className="block max-w-56 truncate">{getValue()}</span>
        ) : (
          <span className="text-fg-muted">—</span>
        ),
    },
    {
      accessorKey: 'visits',
      header: 'Visits',
      enableSorting: true,
      meta: { align: 'right', numeric: true, sortDescFirst: true },
    },
    {
      accessorKey: 'totalSpent',
      header: 'Total spent',
      enableSorting: true,
      meta: { align: 'right', numeric: true, sortDescFirst: true },
      cell: ({ getValue }) => <span className="font-medium">{format(getValue())}</span>,
    },
    {
      accessorKey: 'lastPurchaseAt',
      header: 'Last purchase',
      enableSorting: true,
      meta: { sortDescFirst: true, className: 'whitespace-nowrap text-fg-secondary' },
      cell: ({ getValue }) =>
        getValue() ? (
          <time dateTime={getValue()} title={formatDate(getValue())}>
            {formatRelative(getValue())}
          </time>
        ) : (
          <span className="text-fg-muted">Never</span>
        ),
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      meta: { align: 'right', className: 'w-12' },
      cell: ({ row }) => {
        const customer = row.original;
        return (
          <CellActions>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${customer.name}`}>
                  <Ellipsis strokeWidth={1.75} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => navigate(`/customers/${customer.id}`)}>
                  <Eye strokeWidth={1.75} /> View
                </DropdownMenuItem>
                {customer.deletedAt ? (
                  isAdmin && (
                    <DropdownMenuItem onSelect={() => restore.mutate(customer.id)}>
                      Restore
                    </DropdownMenuItem>
                  )
                ) : (
                  <>
                    <DropdownMenuItem onSelect={() => setEditing(customer)}>
                      <Pencil strokeWidth={1.75} /> Edit
                    </DropdownMenuItem>
                    {isAdmin && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem tone="danger" onSelect={() => setDeleting(customer)}>
                          <Trash2 strokeWidth={1.75} /> Delete
                        </DropdownMenuItem>
                      </>
                    )}
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </CellActions>
        );
      },
    },
  ];

  return (
    <Page>
      <PageHeader
        title="Customers"
        description="Who buys from you, how often and how much."
        actions={
          <Button variant="primary" onClick={() => setEditing('new')}>
            <Plus strokeWidth={1.75} />
            Add customer
          </Button>
        }
      />

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={params.q}
            onChange={(q) => setParams({ q })}
            placeholder="Name, phone or email"
            aria-label="Search customers"
          />
          {isAdmin && (
            <Select
              aria-label="Show"
              className="w-44"
              value={params.status || 'active'}
              onValueChange={(v) => setParams({ status: v === 'active' ? '' : v })}
              options={STATUS_OPTIONS}
            />
          )}
        </div>

        <DataTable
          label="Customers"
          columns={columns}
          data={customers.data?.data}
          total={customers.data?.total}
          page={params.page}
          limit={params.limit}
          sort={params.sort}
          onSortChange={(sort) => setParams({ sort })}
          onPageChange={(page) => setParams({ page })}
          isLoading={customers.isPending}
          isFetching={customers.isFetching}
          onRowClick={(c) => navigate(`/customers/${c.id}`)}
          rowLabel={(c) => `Open ${c.name}`}
          empty={
            customers.isError ? (
              <EmptyState
                icon={Users}
                title="Customers could not be loaded"
                description={customers.error.message}
                action={<Button onClick={() => customers.refetch()}>Try again</Button>}
              />
            ) : params.q ? (
              <EmptyState
                icon={Users}
                title={`No customer matches “${params.q}”`}
                action={<Button onClick={() => setParams({ q: '' })}>Clear search</Button>}
              />
            ) : showingDeleted ? (
              <EmptyState icon={Users} title="No deleted customers" />
            ) : (
              <EmptyState
                icon={Users}
                title="No customers yet"
                description="Add them here or at checkout, then see what each one buys."
                action={
                  <Button variant="primary" onClick={() => setEditing('new')}>
                    Add customer
                  </Button>
                }
              />
            )
          }
        />
      </div>

      <CustomerFormDialog
        open={Boolean(editing)}
        onOpenChange={(open) => !open && setEditing(null)}
        customer={editing === 'new' ? null : editing}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={deleting ? `Delete “${deleting.name}”?` : ''}
        description="They disappear from search and checkout. Their past invoices stay as they are."
        confirmLabel="Delete customer"
        loading={remove.isPending}
        onConfirm={confirmDelete}
      />
    </Page>
  );
}
