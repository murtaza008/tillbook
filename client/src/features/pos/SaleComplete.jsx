import { useEffect, useEffectEvent, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, FileDown, Plus, Printer } from 'lucide-react';
import { PAYMENT_METHOD_LABELS } from '@tillbook/shared/constants';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/Kbd';
import { Skeleton, SkeletonText } from '@/components/ui/Skeleton';
import { toast } from '@/components/ui/Toast';
import { downloadInvoice, printReceipt } from '@/features/receipts/actions';
import { modKeyLabel, useHotkey } from '@/hooks/useHotkey';
import { useMoney } from '@/hooks/useMoney';
import { formatDateTime } from '@/lib/format';
import { saleQuery } from './api';

function Line({ label, value, strong }) {
  return (
    <div className="flex justify-between gap-4">
      <span className={strong ? 'font-medium' : 'text-fg-secondary'}>{label}</span>
      <span className={strong ? 'font-semibold tabular-nums' : 'tabular-nums'}>{value}</span>
    </div>
  );
}

function Receipt({ sale }) {
  const { format } = useMoney();
  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <span className="font-mono font-medium">{sale.invoiceNo}</span>
        <span className="text-sm text-fg-muted">{formatDateTime(sale.createdAt)}</span>
      </div>
      <ul aria-label="Items sold" className="flex flex-col gap-2 px-4 py-3">
        {sale.lines.map((line) => (
          <li key={line.product} className="flex justify-between gap-4">
            <span className="min-w-0">
              <span className="block truncate">{line.name}</span>
              <span className="text-xs text-fg-muted tabular-nums">
                {line.quantity} × {format(line.unitPrice)}
                {line.lineDiscount > 0 && ` · ${format(-line.lineDiscount)}`}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">{format(line.lineTotal)}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-1.5 border-t border-border px-4 py-3">
        <Line label="Subtotal" value={format(sale.subtotal)} />
        {sale.discountTotal > 0 && <Line label="Discounts" value={format(-sale.discountTotal)} />}
        {sale.taxTotal > 0 && (
          <Line label={`Tax (${sale.taxRate}%)`} value={format(sale.taxTotal)} />
        )}
        <Line label="Total" value={format(sale.total)} strong />
        <Line
          label={`Paid by ${PAYMENT_METHOD_LABELS[sale.paymentMethod].toLowerCase()}`}
          value={format(sale.amountTendered)}
        />
        {sale.paymentMethod === 'cash' && <Line label="Change" value={format(sale.change)} />}
      </div>
      <div className="flex justify-between gap-4 border-t border-border px-4 py-2.5 text-sm text-fg-muted">
        <span>Cashier: {sale.cashier.name}</span>
        {sale.customer && <span className="truncate">Customer: {sale.customer.name}</span>}
      </div>
    </div>
  );
}

/**
 * Shown after payment. "New sale" has focus, so Enter starts the next customer; scanning
 * the next item (or just typing) does too, and the typed characters carry over into the
 * search box because the register mounts and focuses before the key lands.
 */
export function SaleComplete({ saleId, onNewSale }) {
  const { format } = useMoney();
  const sale = useQuery(saleQuery(saleId));
  useHotkey(
    'f2',
    (event) => {
      event.preventDefault();
      onNewSale();
    },
    { allowInInputs: true },
  );

  const [printing, setPrinting] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const print = async () => {
    if (!sale.data || printing) return;
    setPrinting(true);
    try {
      await printReceipt(sale.data.id);
    } catch (error) {
      toast.error(error.message, { id: 'receipt' });
    } finally {
      setPrinting(false);
    }
  };
  const download = async () => {
    if (!sale.data || downloading) return;
    setDownloading(true);
    try {
      await downloadInvoice(sale.data);
    } catch (error) {
      toast.error(error.message, { id: 'invoice' });
    } finally {
      setDownloading(false);
    }
  };

  // Ctrl+P prints the receipt, not this screen.
  useHotkey('mod+p', (event) => {
    event.preventDefault();
    print();
  });

  const onKey = useEffectEvent((event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.length !== 1 || event.key === ' ') return;
    if (event.target instanceof Element && event.target.closest('[role="dialog"]')) return;
    onNewSale();
  });
  useEffect(() => {
    const listener = (event) => onKey(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  return (
    <div className="h-full scrollbar-thin overflow-y-auto">
      <div className="mx-auto flex w-full max-w-110 flex-col gap-5 px-4 py-8 md:py-12">
        <h1 className="sr-only">POS</h1>
        {sale.isError ? (
          <Alert title="This sale couldn’t be loaded">{sale.error.message}</Alert>
        ) : !sale.data ? (
          <div className="flex flex-col items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <SkeletonText className="w-40" />
            <Skeleton className="mt-4 h-64 w-full rounded-lg" />
          </div>
        ) : (
          <>
            <div role="status" className="flex flex-col items-center gap-2 text-center">
              <CircleCheck size={36} strokeWidth={1.5} className="text-accent" aria-hidden="true" />
              <h2 className="text-lg font-semibold">Sale complete</h2>
              <p className="text-fg-secondary">
                <span className="font-mono">{sale.data.invoiceNo}</span> · {format(sale.data.total)}{' '}
                by {PAYMENT_METHOD_LABELS[sale.data.paymentMethod].toLowerCase()}
              </p>
            </div>

            {sale.data.paymentMethod === 'cash' && (
              <div className="flex items-center justify-between rounded-lg border border-accent/30 bg-accent-tint px-5 py-4 text-accent">
                <span className="font-medium">Change due</span>
                <span className="text-2xl font-semibold tabular-nums">
                  {format(sale.data.change)}
                </span>
              </div>
            )}

            <Receipt sale={sale.data} />
          </>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="lg"
            onClick={print}
            loading={printing}
            disabled={!sale.data}
            className="[&>span:first-child]:w-full [&>span:first-child]:justify-center"
          >
            <Printer strokeWidth={1.75} />
            Print receipt
            <Kbd className="ml-1 hidden md:inline-flex">{modKeyLabel}+P</Kbd>
          </Button>
          <Button size="lg" onClick={download} loading={downloading} disabled={!sale.data}>
            <FileDown strokeWidth={1.75} />
            Invoice PDF
          </Button>
        </div>

        <Button
          variant="primary"
          size="lg"
          autoFocus
          onClick={onNewSale}
          className="h-12 w-full text-md [&>span:first-child]:w-full [&>span:first-child]:justify-between"
        >
          <span className="flex items-center gap-1.5">
            <Plus strokeWidth={1.75} />
            New sale
          </span>
          <Kbd className="hidden border-white/30 bg-white/10 text-white shadow-none md:inline-flex">
            Enter
          </Kbd>
        </Button>
      </div>
    </div>
  );
}
