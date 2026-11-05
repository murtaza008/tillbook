import { useQuery } from '@tanstack/react-query';
import { Truck } from 'lucide-react';
import { useOutletContext, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { Drawer, DrawerContent, DrawerSection } from '@/components/ui/Drawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { SearchInput } from '@/components/ui/SearchInput';
import { SkeletonText } from '@/components/ui/Skeleton';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from '@/components/ui/Table';
import { receiptQuery, receiptsQuery } from '@/features/stock/api';
import { toApiQuery, useListParams } from '@/hooks/useListParams';
import { useMoney } from '@/hooks/useMoney';
import { formatDateTime } from '@/lib/format';

function ReceiptDrawer({ id, onClose }) {
  const { format } = useMoney();
  const receipt = useQuery(receiptQuery(id));
  const data = receipt.data;

  return (
    <Drawer open={Boolean(id)} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent
        size="lg"
        title={data ? `Receipt ${data.number}` : 'Receipt'}
        description={data ? `${data.supplier} · ${formatDateTime(data.createdAt)}` : undefined}
      >
        {receipt.isPending && (
          <div className="flex flex-col gap-3 p-5">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonText key={i} className="w-full" />
            ))}
          </div>
        )}
        {receipt.isError && (
          <div className="p-5">
            <Alert>{receipt.error.message}</Alert>
          </div>
        )}
        {data && (
          <>
            <DrawerSection>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
                {[
                  ['Supplier', data.supplier],
                  ['Reference', data.reference || '—'],
                  ['Received by', data.userName],
                  ['Units', data.totalQuantity],
                ].map(([label, value]) => (
                  <div key={label} className="flex flex-col gap-0.5">
                    <dt className="text-sm text-fg-muted">{label}</dt>
                    <dd className="truncate">{value}</dd>
                  </div>
                ))}
              </dl>
              {data.note && <p className="mt-3 text-fg-secondary">{data.note}</p>}
            </DrawerSection>
            <DrawerSection title="Products">
              <TableContainer>
                <Table>
                  <THead sticky={false}>
                    <tr>
                      <TH>Product</TH>
                      <TH align="right">Qty</TH>
                      <TH align="right">Unit cost</TH>
                      <TH align="right">Total</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {data.lines.map((line) => (
                      <TR key={line.product}>
                        <TD>
                          <div className="flex min-w-0 flex-col">
                            <span className="truncate">{line.name}</span>
                            <span className="font-mono text-xs text-fg-muted">{line.sku}</span>
                          </div>
                        </TD>
                        <TD numeric>{line.quantity}</TD>
                        <TD numeric>{format(line.unitCost)}</TD>
                        <TD numeric>{format(line.lineTotal)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableContainer>
              <div className="mt-3 flex justify-end gap-3">
                <span className="text-fg-muted">Total cost</span>
                <span className="text-md font-semibold tabular-nums">{format(data.totalCost)}</span>
              </div>
            </DrawerSection>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}

export default function ReceiptsPage() {
  const actions = useOutletContext();
  const { format } = useMoney();
  const [params, setParams] = useListParams({ sort: '-createdAt' });
  const [search, setSearch] = useSearchParams();
  const openId = search.get('receipt');
  const receipts = useQuery(receiptsQuery(toApiQuery(params)));

  const setOpen = (id) =>
    setSearch(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('receipt', id);
        else next.delete('receipt');
        return next;
      },
      { replace: !id },
    );

  const columns = [
    {
      accessorKey: 'number',
      header: 'Receipt',
      cell: ({ getValue }) => <span className="font-mono">{getValue()}</span>,
    },
    {
      accessorKey: 'createdAt',
      header: 'Received',
      enableSorting: true,
      meta: { sortDescFirst: true, className: 'whitespace-nowrap text-fg-secondary' },
      cell: ({ getValue }) => formatDateTime(getValue()),
    },
    { accessorKey: 'supplier', header: 'Supplier', enableSorting: true },
    {
      accessorKey: 'reference',
      header: 'Reference',
      cell: ({ getValue }) => (
        <span className="font-mono text-sm text-fg-secondary">{getValue() || '—'}</span>
      ),
    },
    {
      accessorKey: 'totalQuantity',
      header: 'Units',
      meta: { align: 'right', numeric: true },
    },
    {
      accessorKey: 'totalCost',
      header: 'Total cost',
      enableSorting: true,
      meta: { align: 'right', numeric: true, sortDescFirst: true },
      cell: ({ getValue }) => format(getValue()),
    },
    { accessorKey: 'userName', header: 'Received by', meta: { className: 'text-fg-secondary' } },
  ];

  return (
    <div className="flex flex-col gap-4">
      <SearchInput
        value={params.q}
        onChange={(q) => setParams({ q })}
        placeholder="Receipt number, supplier or reference"
        aria-label="Search receipts"
        className="max-w-80"
      />
      <DataTable
        label="Stock receipts"
        columns={columns}
        data={receipts.data?.data}
        total={receipts.data?.total}
        page={params.page}
        limit={params.limit}
        sort={params.sort}
        onSortChange={(sort) => setParams({ sort })}
        onPageChange={(page) => setParams({ page })}
        isLoading={receipts.isPending}
        isFetching={receipts.isFetching}
        onRowClick={(r) => setOpen(r.id)}
        rowLabel={(r) => `Open receipt ${r.number}`}
        empty={
          params.q ? (
            <EmptyState icon={Truck} title={`No receipts match “${params.q}”`} />
          ) : (
            <EmptyState
              icon={Truck}
              title="No deliveries received yet"
              description="Each delivery you receive is kept here with its supplier and costs."
              action={
                <Button variant="primary" onClick={() => actions.openReceive()}>
                  Receive stock
                </Button>
              }
            />
          )
        }
      />
      <ReceiptDrawer id={openId} onClose={() => setOpen(null)} />
    </div>
  );
}
