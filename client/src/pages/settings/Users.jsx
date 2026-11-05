import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ellipsis, Pencil, Plus, UserCheck, UserX, Users as UsersIcon } from 'lucide-react';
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
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
import { toast } from '@/components/ui/Toast';
import { Tooltip } from '@/components/ui/Tooltip';
import { usersListQuery, useUpdateUser } from '@/features/users/api';
import { UserFormDialog } from '@/features/users/UserFormDialog';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { toApiQuery, useListParams } from '@/hooks/useListParams';
import { formatDateTime, formatRelative } from '@/lib/format';

const ROLE_FILTER = [
  { value: 'all', label: 'All roles' },
  { value: 'admin', label: 'Admins' },
  { value: 'staff', label: 'Staff' },
];
const STATUS_FILTER = [
  { value: 'all', label: 'Any status' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

function RowMenu({ user, isSelf, onEdit, onToggleActive }) {
  if (user.isDemo) {
    return (
      <Tooltip content="Demo accounts are shared and can’t be changed" side="left">
        <span tabIndex={0} className="inline-flex rounded-md">
          <Button variant="ghost" size="icon-sm" disabled aria-label={`Actions for ${user.name}`}>
            <Ellipsis strokeWidth={1.75} />
          </Button>
        </span>
      </Tooltip>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${user.name}`}>
          <Ellipsis strokeWidth={1.75} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil strokeWidth={1.75} /> Edit
        </DropdownMenuItem>
        {!isSelf && (
          <>
            <DropdownMenuSeparator />
            {user.active ? (
              <DropdownMenuItem tone="danger" onSelect={onToggleActive}>
                <UserX strokeWidth={1.75} /> Deactivate
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={onToggleActive}>
                <UserCheck strokeWidth={1.75} /> Reactivate
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function UsersPage() {
  const me = useCurrentUser();
  const [params, setParams] = useListParams({ sort: 'name', role: '', status: '' });
  const query = useQuery(usersListQuery(toApiQuery(params)));
  const update = useUpdateUser();

  const [editing, setEditing] = useState(null); // user | 'new' | null
  const [deactivating, setDeactivating] = useState(null);

  const setActive = (user, active) =>
    update.mutate(
      { id: user.id, values: { active } },
      {
        onSuccess: () => {
          setDeactivating(null);
          toast.success(active ? `${user.name} can sign in again` : `${user.name} was deactivated`);
        },
        onError: (err) => toast.error(err.message),
      },
    );

  const columns = [
    {
      accessorKey: 'name',
      header: 'Name',
      enableSorting: true,
      cell: ({ row }) => {
        const user = row.original;
        return (
          <div className="flex min-w-0 flex-col">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="truncate">{user.name}</span>
              {user.id === me.id && <Badge tone="outline">You</Badge>}
              {user.isDemo && <Badge>Demo</Badge>}
            </span>
            <span className="truncate text-sm text-fg-muted">{user.email}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'role',
      header: 'Role',
      enableSorting: true,
      cell: ({ getValue }) =>
        getValue() === 'admin' ? <Badge tone="accent">Admin</Badge> : <Badge>Staff</Badge>,
    },
    {
      accessorKey: 'active',
      header: 'Status',
      cell: ({ getValue }) =>
        getValue() ? (
          <span className="inline-flex items-center gap-1.5 text-fg-secondary">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" /> Active
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-fg-muted">
            <span className="size-1.5 rounded-full bg-fg-faint" aria-hidden="true" /> Inactive
          </span>
        ),
    },
    {
      accessorKey: 'lastLoginAt',
      header: 'Last sign-in',
      enableSorting: true,
      meta: { sortDescFirst: true },
      cell: ({ getValue }) =>
        getValue() ? (
          <time
            dateTime={getValue()}
            title={formatDateTime(getValue())}
            className="text-fg-secondary"
          >
            {formatRelative(getValue())}
          </time>
        ) : (
          <span className="text-fg-muted">Never</span>
        ),
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      meta: { align: 'right', className: 'w-12' },
      cell: ({ row }) => (
        <CellActions>
          <RowMenu
            user={row.original}
            isSelf={row.original.id === me.id}
            onEdit={() => setEditing(row.original)}
            onToggleActive={() =>
              row.original.active ? setDeactivating(row.original) : setActive(row.original, true)
            }
          />
        </CellActions>
      ),
    },
  ];

  const filtered = Boolean(params.q || params.role || params.status);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={params.q}
          onChange={(q) => setParams({ q })}
          placeholder="Search name or email"
          aria-label="Search users"
        />
        <Select
          aria-label="Filter by role"
          className="w-36"
          value={params.role || 'all'}
          onValueChange={(role) => setParams({ role: role === 'all' ? '' : role })}
          options={ROLE_FILTER}
        />
        <Select
          aria-label="Filter by status"
          className="w-36"
          value={params.status || 'all'}
          onValueChange={(status) => setParams({ status: status === 'all' ? '' : status })}
          options={STATUS_FILTER}
        />
        <Button variant="primary" className="ml-auto" onClick={() => setEditing('new')}>
          <Plus strokeWidth={1.75} /> Add user
        </Button>
      </div>

      <DataTable
        label="Users"
        columns={columns}
        data={query.data?.data}
        total={query.data?.total}
        page={params.page}
        limit={params.limit}
        sort={params.sort}
        onSortChange={(sort) => setParams({ sort })}
        onPageChange={(page) => setParams({ page })}
        isLoading={query.isPending}
        isFetching={query.isFetching}
        onRowClick={(user) => !user.isDemo && setEditing(user)}
        rowLabel={(user) => `Edit ${user.name}`}
        empty={
          query.isError ? (
            <EmptyState
              icon={UsersIcon}
              title="Users could not be loaded"
              description={query.error.message}
              action={<Button onClick={() => query.refetch()}>Try again</Button>}
            />
          ) : filtered ? (
            <EmptyState
              icon={UsersIcon}
              title="No users match these filters"
              action={
                <Button onClick={() => setParams({ q: '', role: '', status: '' })}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={UsersIcon}
              title="Only you so far"
              description="Add staff so each sale shows who rang it up."
              action={
                <Button variant="primary" onClick={() => setEditing('new')}>
                  Add user
                </Button>
              }
            />
          )
        }
      />

      <UserFormDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        user={editing === 'new' ? null : editing}
        currentUserId={me.id}
      />

      <ConfirmDialog
        open={deactivating !== null}
        onOpenChange={(open) => !open && setDeactivating(null)}
        title={deactivating ? `Deactivate ${deactivating.name}?` : ''}
        description="They are signed out right away and can’t sign in until you reactivate them. Their past sales stay as they are."
        confirmLabel="Deactivate"
        loading={update.isPending}
        onConfirm={() => setActive(deactivating, false)}
      />
    </div>
  );
}
