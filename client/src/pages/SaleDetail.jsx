import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, FileDown, Printer, ReceiptText, Undo2 } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router';
import { PAYMENT_METHOD_LABELS, RETURN_REASONS } from '@tillbook/shared/constants';
import { returnableQuantity } from '@tillbook/shared/sale';
import { Page } from '@/components/layout/Page';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Skeleton, SkeletonText } from '@/components/ui/Skeleton';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from '@/components/ui/Table';
import { toast } from '@/components/ui/Toast';
import { Tooltip } from '@/components/ui/Tooltip';
import { saleQuery } from '@/features/pos/api';
import { downloadInvoice, printReceipt, printReturnReceipt } from '@/features/receipts/actions';
import { ReturnDialog } from '@/features/sales/ReturnDialog';
import { SaleStatusBadge } from '@/features/sales/SaleStatusBadge';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { useIsAdmin } from '@/hooks/useCurrentUser';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { PageTitle } from '@/components/ui/PageTitle';

function Line({ label, value, strong, muted, className }) {
  return (
    <div className={cn('flex justify-between gap-4', className)}>
      <dt className={strong ? 'font-medium' : 'text-fg-secondary'}>{label}</dt>
      <dd
        className={cn(
          'tabular-nums',
          strong && 'text-md font-semibold',
          muted && 'text-fg-secondary',
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <Page>
      <div className="flex flex-col gap-2 pb-5">
        <SkeletonText className="w-24" />
        <Skeleton className="h-8 w-56" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Skeleton className="h-80 rounded-lg" />
        <Skeleton className="h-64 rounded-lg" />
      </div>
    </Page>
  );
}

function ItemsTable({ sale, isAdmin }) {
  const { format } = useMoney();
  return (
    <TableContainer className="rounded-b-none border-0 border-b">
      <Table aria-label="Items">
        <THead sticky={false}>
          <tr>
            <TH>Item</TH>
            <TH align="right">Qty</TH>
            <TH align="right">Returned</TH>
            <TH align="right">Price</TH>
            <TH align="right">Discount</TH>
            <TH align="right">Total</TH>
            {isAdmin && <TH align="right">Profit</TH>}
          </tr>
        </THead>
        <TBody>
          {sale.lines.map((line) => (
            <TR key={line.product}>
              <TD className="py-2">
                <Link
                  to={`/products?product=${line.product}`}
                  className="flex flex-col hover:underline"
                >
                  <span>{line.name}</span>
                  <span className="font-mono text-xs text-fg-muted">{line.sku}</span>
                </Link>
              </TD>
              <TD numeric>{line.quantity}</TD>
              <TD numeric className={line.returnedQuantity ? 'text-warning' : 'text-fg-muted'}>
                {line.returnedQuantity || '—'}
              </TD>
              <TD numeric>{format(line.unitPrice)}</TD>
              <TD numeric className="text-fg-secondary">
                {line.lineDiscount ? format(-line.lineDiscount) : '—'}
              </TD>
              <TD numeric className="font-medium">
                {format(line.lineTotal)}
              </TD>
              {isAdmin && (
                <TD numeric className={line.profit < 0 ? 'text-danger' : 'text-fg-secondary'}>
                  {format(line.profit)}
                </TD>
              )}
            </TR>
          ))}
        </TBody>
      </Table>
    </TableContainer>
  );
}

function Totals({ sale }) {
  const { format } = useMoney();
  return (
    <dl className="ml-auto flex w-full max-w-80 flex-col gap-1.5 p-4">
      <Line label="Subtotal" value={format(sale.subtotal)} />
      {sale.lineDiscountTotal > 0 && (
        <Line label="Item discounts" value={format(-sale.lineDiscountTotal)} />
      )}
      {sale.cartDiscountAmount > 0 && (
        <Line
          label={
            sale.cartDiscount?.type === 'percent'
              ? `Sale discount (${sale.cartDiscount.value}%)`
              : 'Sale discount'
          }
          value={format(-sale.cartDiscountAmount)}
        />
      )}
      {sale.taxTotal > 0 && <Line label={`Tax (${sale.taxRate}%)`} value={format(sale.taxTotal)} />}
      <Line
        label="Total"
        value={format(sale.total)}
        strong
        className="border-t border-border pt-2"
      />
      {sale.refundedTotal > 0 && (
        <>
          <Line label="Refunded" value={format(-sale.refundedTotal)} />
          <Line label="Kept" value={format(sale.total - sale.refundedTotal)} strong />
        </>
      )}
    </dl>
  );
}

function ReturnsCard({ sale, onPrint }) {
  const { format } = useMoney();
  return (
    <Card>
      <CardHeader title="Returns" />
      {sale.returns.length === 0 ? (
        <CardBody className="text-fg-muted">No returns on this invoice.</CardBody>
      ) : (
        <ul className="divide-y divide-border">
          {sale.returns.map((ret) => (
            <li key={ret.id} className="flex items-start gap-3 px-4 py-3">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-medium">{ret.number}</span>
                  <span className="font-medium tabular-nums">{format(-ret.totalRefund)}</span>
                </span>
                <span className="text-xs text-fg-muted">
                  {formatDateTime(ret.createdAt)} · {ret.user.name}
                </span>
                <span className="text-sm text-fg-secondary">
                  {ret.lines.map((l) => `${l.quantity} × ${l.name}`).join(', ')}
                </span>
                <span className="text-xs text-fg-muted">
                  {RETURN_REASONS[ret.reason]} · refunded by{' '}
                  {PAYMENT_METHOD_LABELS[ret.refundMethod].toLowerCase()}
                  {ret.note && ` · ${ret.note}`}
                </span>
              </div>
              <Tooltip content="Print return receipt">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onPrint(ret.id)}
                  aria-label={`Print return receipt ${ret.number}`}
                >
                  <Printer strokeWidth={1.75} />
                </Button>
              </Tooltip>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** One invoice: lines, totals, payment, returns, and the actions that go with them. */
export default function SaleDetailPage() {
  const { id } = useParams();
  const isAdmin = useIsAdmin();
  const { format } = useMoney();
  const [search, setSearch] = useSearchParams();
  const sale = useQuery(saleQuery(id));
  const [returnOpen, setReturnOpen] = useState(search.get('return') === '1');
  const [print, printing] = useAsyncAction(printReceipt, { toastId: 'receipt' });
  const [printReturn] = useAsyncAction(printReturnReceipt, { toastId: 'receipt' });
  const [download, downloading] = useAsyncAction(downloadInvoice, { toastId: 'invoice' });

  if (sale.isPending) return <DetailSkeleton />;
  if (sale.isError) {
    return (
      <Page>
        <Alert
          title={sale.error.status === 404 ? 'Sale not found' : 'This sale couldn’t be loaded'}
        >
          {sale.error.status === 404
            ? 'It may have been typed wrong. Find it on the Sales page.'
            : sale.error.message}{' '}
          <Link to="/sales" className="underline">
            Back to sales
          </Link>
        </Alert>
      </Page>
    );
  }

  const data = sale.data;
  const canReturn = data.lines.some((line) => returnableQuantity(line) > 0);
  const setReturn = (open) => {
    setReturnOpen(open);
    if (!open && search.get('return')) {
      setSearch(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('return');
          return next;
        },
        { replace: true },
      );
    }
  };

  const onReturned = (ret) => {
    setReturn(false);
    toast.success(`${ret.number} saved`, {
      description: `${format(ret.totalRefund)} refunded by ${PAYMENT_METHOD_LABELS[ret.refundMethod].toLowerCase()}. The items are back in stock.`,
      action: { label: 'Print receipt', onClick: () => printReturn(ret.id) },
      duration: 10_000,
    });
  };

  return (
    <Page>
      <div className="flex flex-col gap-4 pb-5">
        <Link
          to="/sales"
          className="inline-flex w-fit items-center gap-1 text-sm text-fg-secondary hover:text-fg"
        >
          <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
          Sales
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-col gap-1">
            <PageTitle>{data.invoiceNo}</PageTitle>
            <h1 className="flex items-center gap-3 text-xl font-semibold">
              <span className="font-mono">{data.invoiceNo}</span>
              <SaleStatusBadge status={data.status} />
            </h1>
            <p className="text-fg-secondary">
              {formatDateTime(data.createdAt)} · {data.itemCount}{' '}
              {data.itemCount === 1 ? 'item' : 'items'} · {format(data.total)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => print(data.id)} loading={printing}>
              <Printer strokeWidth={1.75} />
              Print receipt
            </Button>
            <Button onClick={() => download(data)} loading={downloading}>
              <FileDown strokeWidth={1.75} />
              Invoice PDF
            </Button>
            <Button variant="primary" onClick={() => setReturn(true)} disabled={!canReturn}>
              <Undo2 strokeWidth={1.75} />
              Return items
            </Button>
          </div>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="overflow-hidden">
          <CardHeader title="Items" />
          <ItemsTable sale={data} isAdmin={isAdmin} />
          <Totals sale={data} />
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="Payment" />
            <dl className="flex flex-col gap-2 p-4">
              <Line label="Method" value={PAYMENT_METHOD_LABELS[data.paymentMethod]} muted />
              <Line label="Received" value={format(data.amountTendered)} muted />
              {data.paymentMethod === 'cash' && (
                <Line label="Change" value={format(data.change)} muted />
              )}
              <Line label="Cashier" value={data.cashier.name} muted />
              <Line
                label="Customer"
                value={
                  data.customer ? (
                    <Link
                      to={`/customers/${data.customer.id}`}
                      className="text-accent hover:underline"
                    >
                      {data.customer.name}
                    </Link>
                  ) : (
                    'Walk-in'
                  )
                }
                muted
              />
              {isAdmin && (
                <>
                  <Line
                    label="Cost of goods"
                    value={format(data.costTotal - data.returnedCost)}
                    muted
                    className="border-t border-border pt-2"
                  />
                  <Line label="Profit" value={format(data.profit)} strong />
                </>
              )}
            </dl>
          </Card>
          <ReturnsCard sale={data} onPrint={printReturn} />
          {!canReturn && data.status === 'returned' && (
            <p className="flex items-center gap-2 text-sm text-fg-muted">
              <ReceiptText size={14} strokeWidth={1.75} aria-hidden="true" />
              Everything on this invoice has been returned.
            </p>
          )}
        </div>
      </div>

      {canReturn && (
        <ReturnDialog sale={data} open={returnOpen} onOpenChange={setReturn} onDone={onReturned} />
      )}
    </Page>
  );
}
