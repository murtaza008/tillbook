import { useState } from 'react';
import { Banknote, CreditCard, Landmark } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { RETURN_REASONS } from '@tillbook/shared/constants';
import { lineRefund, returnableQuantity } from '@tillbook/shared/sale';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/Dialog';
import { Field, FieldLabel } from '@/components/ui/Field';
import { Textarea } from '@/components/ui/Input';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { Select } from '@/components/ui/Select';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { useCreateReturn } from './api';

const REASON_OPTIONS = Object.entries(RETURN_REASONS).map(([value, label]) => ({ value, label }));
const METHODS = [
  { value: 'cash', label: 'Cash', icon: Banknote },
  { value: 'card', label: 'Card', icon: CreditCard },
  { value: 'bank_transfer', label: 'Bank transfer', icon: Landmark },
];

const newClientId = () => globalThis.crypto?.randomUUID?.();

function ReturnForm({ sale, onDone, onClose }) {
  const { format } = useMoney();
  const createReturn = useCreateReturn(sale.id);
  const returnable = sale.lines.filter((line) => returnableQuantity(line) > 0);
  const [quantities, setQuantities] = useState({});
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [refundMethod, setRefundMethod] = useState(sale.paymentMethod);
  const [touched, setTouched] = useState(false);
  // One id per opening: a retry after a timeout never refunds twice.
  const [clientId] = useState(newClientId);

  const chosen = returnable
    .map((line) => ({ line, quantity: quantities[line.product] ?? 0 }))
    .filter((c) => c.quantity > 0);
  const refund = chosen.reduce((sum, c) => sum + lineRefund(c.line, c.quantity).refund, 0);
  const items = chosen.reduce((sum, c) => sum + c.quantity, 0);
  const errors = {
    lines: chosen.length === 0 ? 'Choose at least one item to return' : null,
    reason: reason ? null : 'Choose a reason',
    note: reason === 'other' && !note.trim() ? 'Say why the items came back' : null,
  };
  const invalid = Object.values(errors).some(Boolean);

  const submit = (event) => {
    event.preventDefault();
    setTouched(true);
    if (invalid || createReturn.isPending) return;
    createReturn.mutate(
      {
        clientId,
        lines: chosen.map((c) => ({ product: c.line.product, quantity: c.quantity })),
        reason,
        note: note.trim() || undefined,
        refundMethod,
      },
      { onSuccess: onDone },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-col">
      <DialogBody className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <FieldLabel>Items to return</FieldLabel>
            <Button
              variant="link"
              size="sm"
              onClick={() =>
                setQuantities(
                  Object.fromEntries(returnable.map((l) => [l.product, returnableQuantity(l)])),
                )
              }
            >
              Return everything
            </Button>
          </div>
          <ul className="divide-y divide-border rounded-md border border-border" aria-label="Items">
            {returnable.map((line) => {
              const left = returnableQuantity(line);
              const quantity = quantities[line.product] ?? 0;
              return (
                <li key={line.product} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{line.name}</span>
                    <span className="text-xs text-fg-muted">
                      {line.quantity} sold
                      {line.returnedQuantity > 0 && ` · ${line.returnedQuantity} already back`}
                      {' · '}
                      {format(line.unitPrice)} each
                    </span>
                  </div>
                  <NumberStepper
                    value={quantity}
                    min={0}
                    max={left}
                    label={`Quantity of ${line.name} to return`}
                    onChange={(q) => setQuantities({ ...quantities, [line.product]: q })}
                  />
                  <span
                    className={cn(
                      'w-20 text-right tabular-nums',
                      quantity ? 'font-medium' : 'text-fg-faint',
                    )}
                  >
                    {format(quantity ? lineRefund(line, quantity).refund : 0)}
                  </span>
                </li>
              );
            })}
          </ul>
          {touched && errors.lines && (
            <p role="alert" className="text-sm text-danger">
              {errors.lines}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Reason" required error={touched ? errors.reason : undefined}>
            <Select
              value={reason}
              onValueChange={setReason}
              placeholder="Choose a reason"
              options={REASON_OPTIONS}
            />
          </Field>
          <div className="flex flex-col gap-1.5">
            <FieldLabel id="refund-method-label">Refund by</FieldLabel>
            <RadioGroup.Root
              value={refundMethod}
              onValueChange={setRefundMethod}
              aria-labelledby="refund-method-label"
              className="grid grid-cols-3 gap-1.5"
            >
              {METHODS.map(({ value, label, icon: Icon }) => (
                <RadioGroup.Item
                  key={value}
                  value={value}
                  aria-label={label}
                  className={cn(
                    'flex h-8 items-center justify-center gap-1.5 rounded-md border px-1.5 text-sm font-medium transition-colors duration-100',
                    'border-border-strong bg-surface text-fg-secondary hover:bg-subtle',
                    'data-[state=checked]:border-accent data-[state=checked]:bg-accent-tint data-[state=checked]:text-accent',
                  )}
                >
                  <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{value === 'bank_transfer' ? 'Bank' : label}</span>
                </RadioGroup.Item>
              ))}
            </RadioGroup.Root>
          </div>
        </div>

        <Field
          label="Note"
          hint={reason === 'other' ? undefined : 'Optional'}
          required={reason === 'other'}
          error={touched ? errors.note : undefined}
        >
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            rows={2}
            className="min-h-14"
          />
        </Field>

        <div className="flex items-center justify-between rounded-md bg-subtle px-4 py-3">
          <span className="text-fg-secondary">
            {items} {items === 1 ? 'item' : 'items'} back into stock
          </span>
          <span className="text-xl font-semibold tabular-nums">{format(refund)}</span>
        </div>

        {createReturn.error && (
          <Alert title="The return wasn’t saved">
            {createReturn.error.isNetwork
              ? 'Can’t reach the server. Try again: the refund will never be recorded twice.'
              : createReturn.error.message}
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={createReturn.isPending}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={createReturn.isPending}>
          Refund {format(refund)}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Return items from one invoice. Quantities are limited to what can still be returned. */
export function ReturnDialog({ sale, open, onOpenChange, onDone }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        title={`Return items from ${sale.invoiceNo}`}
        description="Returned items go back into stock and the refund is recorded on this invoice."
        onInteractOutside={(event) => event.preventDefault()}
      >
        <ReturnForm sale={sale} onDone={onDone} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
