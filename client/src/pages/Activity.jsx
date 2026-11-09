import { useQuery } from '@tanstack/react-query';
import { ArrowRight, History } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { ACTIVITY_ACTION_LABELS, ACTIVITY_ENTITIES } from '@tillbook/shared/constants';
import { Page } from '@/components/layout/Page';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { DateRangeFilter } from '@/components/ui/DateRangeFilter';
import { Drawer, DrawerContent } from '@/components/ui/Drawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
import { SkeletonText } from '@/components/ui/Skeleton';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from '@/components/ui/Table';
import { activityListQuery, activityQuery } from '@/features/activity/api';
import { diffRows, entityLink, fieldLabel, formatValue } from '@/features/activity/format';
import { usersListQuery } from '@/features/users/api';
import { toApiQuery, useListParams } from '@/hooks/useListParams';
import { useMoney } from '@/hooks/useMoney';
import { rangeToInstants } from '@/lib/dates';
import { formatDateTime, formatRelative } from '@/lib/format';

const ALL = 'all';
const fromSelect = (value) => (value === ALL ? '' : value);
const ENTITY_OPTIONS = [
  { value: ALL, label: 'Everything' },
  ...Object.entries(ACTIVITY_ENTITIES).map(([value, label]) => ({ value, label })),
];
const ACTION_OPTIONS = [
  { value: ALL, label: 'Any action' },
  ...Object.entries(ACTIVITY_ACTION_LABELS).map(([value, label]) => ({ value, label })),
];
const ACTION_TONES = { create: 'accent', update: 'neutral', delete: 'danger', restore: 'outline' };

function ActionBadge({ action }) {
  return (
    <Badge tone={ACTION_TONES[action] ?? 'neutral'}>
      {ACTIVITY_ACTION_LABELS[action] ?? action}
    </Badge>
  );
}

function Value({ field, value }) {
  const { format } = useMoney();
  const text = formatValue(field, value, { money: format, date: formatDateTime });
  const block = typeof value === 'object' && value !== null;
  if (text === '—') return <span className="text-fg-muted">—</span>;
  return block ? (
    <pre className="max-h-48 overflow-auto rounded-sm bg-subtle p-2 font-mono text-xs whitespace-pre-wrap">
      {text}
    </pre>
  ) : (
    <span className="wrap-break-word">{text}</span>
  );
}

function EntryDetail({ id }) {
  const entry = useQuery(activityQuery(id));
  if (entry.isPending) {
    return (
      <div className="flex flex-col gap-3 p-5">
        {[0, 1, 2, 3].map((i) => (
          <SkeletonText key={i} className="w-full" />
        ))}
      </div>
    );
  }
  if (entry.isError) return <Alert className="m-5">{entry.error.message}</Alert>;

  const e = entry.data;
  const rows = diffRows(e.changes);
  const isUpdate = e.changes.before && e.changes.after;
  const link = entityLink(e);

  return (
    <div className="flex flex-col gap-5 p-5">
      <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-2 text-base">
        <dt className="text-fg-muted">Who</dt>
        <dd>{e.user.name}</dd>
        <dt className="text-fg-muted">When</dt>
        <dd>
          {formatDateTime(e.createdAt)}{' '}
          <span className="text-fg-muted">({formatRelative(e.createdAt)})</span>
        </dd>
        <dt className="text-fg-muted">What</dt>
        <dd className="flex items-center gap-2">
          <ActionBadge action={e.action} />
          {ACTIVITY_ENTITIES[e.entity] ?? e.entity}
        </dd>
        {e.ip && (
          <>
            <dt className="text-fg-muted">IP address</dt>
            <dd className="font-mono text-sm">{e.ip}</dd>
          </>
        )}
      </dl>

      {rows.length === 0 ? (
        <p className="text-fg-muted">No field details were recorded for this entry.</p>
      ) : (
        <TableContainer>
          <Table aria-label="Changes">
            <THead sticky={false}>
              <tr>
                <TH>Field</TH>
                {isUpdate ? (
                  <>
                    <TH>Before</TH>
                    <TH>After</TH>
                  </>
                ) : (
                  <TH>{e.changes.after ? 'Value' : 'Value before'}</TH>
                )}
              </tr>
            </THead>
            <TBody>
              {rows.map((row) => (
                <TR key={row.key}>
                  <TD className="w-36 py-2 align-top text-fg-secondary">{row.label}</TD>
                  {isUpdate ? (
                    <>
                      <TD className="py-2 align-top text-fg-secondary line-through decoration-fg-faint">
                        <Value field={row.key} value={row.before} />
                      </TD>
                      <TD className="py-2 align-top font-medium">
                        <Value field={row.key} value={row.after} />
                      </TD>
                    </>
                  ) : (
                    <TD className="py-2 align-top">
                      <Value field={row.key} value={e.changes.after ? row.after : row.before} />
                    </TD>
                  )}
                </TR>
              ))}
            </TBody>
          </Table>
        </TableContainer>
      )}

      {link && (
        <Button asChild className="w-fit">
          <Link to={link}>
            Open {(ACTIVITY_ENTITIES[e.entity] ?? 'item').toLowerCase()}
            <ArrowRight strokeWidth={1.75} />
          </Link>
        </Button>
      )}
    </div>
  );
}

export default function ActivityPage() {
  const [search, setSearch] = useSearchParams();
  const openId = search.get('entry');
  const [params, setParams] = useListParams({
    sort: '-createdAt',
    limit: 50,
    entity: '',
    action: '',
    user: '',
    entityId: '',
    range: '',
    from: '',
    to: '',
  });
  const { range, from, to, ...rest } = params;
  const activity = useQuery(
    activityListQuery(toApiQuery({ ...rest, ...rangeToInstants({ range, from, to }) })),
  );
  const users = useQuery(usersListQuery({ limit: 100, sort: 'name' }));
  const rowsById = new Map((activity.data?.data ?? []).map((e) => [e.id, e]));
  const openRow = openId ? rowsById.get(openId) : null;

  const setOpen = (id) =>
    setSearch(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('entry', id);
        else next.delete('entry');
        return next;
      },
      { replace: Boolean(!id) },
    );

  const columns = [
    {
      accessorKey: 'createdAt',
      header: 'When',
      enableSorting: true,
      meta: { sortDescFirst: true, className: 'whitespace-nowrap text-fg-secondary' },
      cell: ({ getValue }) => (
        <time dateTime={getValue()} title={formatDateTime(getValue())}>
          {formatDateTime(getValue())}
        </time>
      ),
    },
    {
      id: 'user',
      header: 'Who',
      meta: { className: 'whitespace-nowrap' },
      cell: ({ row }) => row.original.user.name,
    },
    {
      accessorKey: 'action',
      header: 'Action',
      cell: ({ getValue }) => <ActionBadge action={getValue()} />,
    },
    {
      id: 'subject',
      header: 'What',
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{row.original.label || '—'}</span>
          <span className="text-xs text-fg-muted">
            {ACTIVITY_ENTITIES[row.original.entity] ?? row.original.entity}
          </span>
        </span>
      ),
    },
    {
      id: 'fields',
      header: 'Changed',
      meta: { className: 'text-fg-secondary' },
      cell: ({ row }) =>
        row.original.action === 'update' ? (
          <span className="block max-w-72 truncate">
            {row.original.fields.map(fieldLabel).join(', ')}
          </span>
        ) : (
          <span className="text-fg-muted">—</span>
        ),
    },
  ];

  const userOptions = [
    { value: ALL, label: 'Anyone' },
    ...(users.data?.data ?? []).map((u) => ({ value: u.id, label: u.name })),
  ];
  const filtered = Boolean(
    params.q || params.entity || params.action || params.user || params.entityId || params.range,
  );
  const clear = () =>
    setParams({
      q: '',
      entity: '',
      action: '',
      user: '',
      entityId: '',
      range: '',
      from: '',
      to: '',
    });

  return (
    <Page>
      <PageHeader
        title="Activity"
        description="Every change to products, stock, sales, customers, users and settings: who, when and what."
      />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={params.q}
            onChange={(q) => setParams({ q })}
            placeholder="Product, invoice, customer…"
            aria-label="Search activity"
          />
          <Select
            aria-label="Filter by type"
            className="w-44"
            value={params.entity || ALL}
            onValueChange={(v) => setParams({ entity: fromSelect(v) })}
            options={ENTITY_OPTIONS}
          />
          <Select
            aria-label="Filter by action"
            className="w-36"
            value={params.action || ALL}
            onValueChange={(v) => setParams({ action: fromSelect(v) })}
            options={ACTION_OPTIONS}
          />
          <Select
            aria-label="Filter by user"
            className="w-40"
            value={params.user || ALL}
            onValueChange={(v) => setParams({ user: fromSelect(v) })}
            options={userOptions}
          />
          <DateRangeFilter value={params} onChange={setParams} />
          {filtered && (
            <Button variant="ghost" onClick={clear}>
              Clear filters
            </Button>
          )}
        </div>
        {params.entityId && (
          <p className="text-sm text-fg-secondary">
            Showing the history of one item.{' '}
            <Button variant="link" size="sm" onClick={() => setParams({ entityId: '' })}>
              Show everything
            </Button>
          </p>
        )}

        <DataTable
          label="Activity"
          columns={columns}
          data={activity.data?.data}
          total={activity.data?.total}
          page={params.page}
          limit={params.limit}
          sort={params.sort}
          onSortChange={(sort) => setParams({ sort })}
          onPageChange={(page) => setParams({ page })}
          isLoading={activity.isPending}
          isFetching={activity.isFetching}
          onRowClick={(e) => setOpen(e.id)}
          rowLabel={(e) =>
            `${ACTIVITY_ACTION_LABELS[e.action] ?? e.action} ${ACTIVITY_ENTITIES[e.entity] ?? e.entity} ${e.label} by ${e.user.name}`
          }
          empty={
            activity.isError ? (
              <EmptyState
                icon={History}
                title="Activity could not be loaded"
                description={activity.error.message}
                action={<Button onClick={() => activity.refetch()}>Try again</Button>}
              />
            ) : filtered ? (
              <EmptyState
                icon={History}
                title="Nothing matches these filters"
                action={<Button onClick={clear}>Clear filters</Button>}
              />
            ) : (
              <EmptyState
                icon={History}
                title="No activity yet"
                description="Changes appear here as people work."
              />
            )
          }
        />
      </div>

      <Drawer open={Boolean(openId)} onOpenChange={(open) => !open && setOpen(null)}>
        <DrawerContent
          size="md"
          title={
            openRow
              ? `${ACTIVITY_ACTION_LABELS[openRow.action]} ${(ACTIVITY_ENTITIES[openRow.entity] ?? openRow.entity).toLowerCase()}`
              : 'Activity'
          }
          description={openRow?.label || undefined}
        >
          {openId && <EntryDetail id={openId} />}
        </DrawerContent>
      </Drawer>
    </Page>
  );
}
