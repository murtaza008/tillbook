import { useState } from 'react';
import { Banknote, CreditCard, Landmark } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { parseMoney, toMajorString } from '@tillbook/shared/money';
import { changeDue, quickCashAmounts } from '@tillbook/shared/sale';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/Dialog';
import { Field, FieldLabel } from '@/components/ui/Field';
import { Kbd } from '@/components/ui/Kbd';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { CustomerPicker } from './CustomerPicker';

const METHODS = [
  { value: 'cash', label: 'Cash', icon: Banknote },
  { value: 'card', label: 'Card', icon: CreditCard },
  { value: 'bank_transfer', label: 'Bank transfer', icon: Landmark },
];

function errorTitle(error) {
  if (error.isNetwork) return 'Can’t reach the server';
  if (error.code === 'INSUFFICIENT_STOCK') return 'Not enough stock';
  if (error.code === 'PRICE_CHANGED') return 'Prices changed';
  return 'The sale wasn’t saved';
}

function errorText(error) {
  if (error.isNetwork) {
    return 'The sale may not have gone through. Try again: it will never be charged twice.';
  }
  return error.message;
}

function CheckoutForm({
  totals,
  itemCount,
  customer,
  onCustomer,
  onSubmit,
  pending,
  error,
  onClose,
}) {
  const { format, digits } = useMoney();
  const [method, setMethod] = useState('cash');
  const [tendered, setTendered] = useState('');

  const total = totals.total;
  const tenderedMinor = parseMoney(tendered, digits);
  const change = changeDue(total, tenderedMinor);
  const cashReady = method !== 'cash' || change !== null;
  const quick = quickCashAmounts(total, digits);

  const submit = (event) => {
    event.preventDefault();
    if (!cashReady || pending) return;
    onSubmit({ paymentMethod: method, amountTendered: method === 'cash' ? tenderedMinor : null });
  };

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-col">
      <DialogBody className="flex flex-col gap-5">
        <div className="flex items-end justify-between rounded-md border border-border bg-bg px-4 py-3">
          <div className="flex flex-col">
            <span className="text-sm text-fg-secondary">Total due</span>
            <span className="text-xs text-fg-muted">
              {itemCount} {itemCount === 1 ? 'item' : 'items'}
              {totals.discountTotal > 0 && ` · ${format(totals.discountTotal)} discount`}
            </span>
          </div>
          <span className="text-2xl font-semibold tabular-nums">{format(total)}</span>
        </div>

        <div className="flex flex-col gap-1.5">
          <FieldLabel id="payment-method-label">Payment method</FieldLabel>
          <RadioGroup.Root
            value={method}
            onValueChange={setMethod}
            aria-labelledby="payment-method-label"
            className="grid grid-cols-3 gap-2"
          >
            {METHODS.map(({ value, label, icon: Icon }) => (
              <RadioGroup.Item
                key={value}
                value={value}
                className={cn(
                  'flex h-16 flex-col items-center justify-center gap-1 rounded-md border text-sm font-medium transition-colors duration-100',
                  'border-border-strong bg-surface text-fg-secondary hover:bg-subtle',
                  'data-[state=checked]:border-accent data-[state=checked]:bg-accent-tint data-[state=checked]:text-accent data-[state=checked]:ring-1 data-[state=checked]:ring-accent',
                )}
              >
                <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                {label}
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>
        </div>

        {method === 'cash' ? (
          <div className="flex flex-col gap-3">
            <Field label="Amount received">
              <MoneyInput
                autoFocus
                value={tendered}
                onChange={setTendered}
                className="h-11 text-lg font-medium"
              />
            </Field>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick cash amounts">
              {quick.map((amount, index) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setTendered(toMajorString(amount, digits))}
                  aria-pressed={tenderedMinor === amount}
                  className={cn(
                    'h-9 min-w-20 flex-1 rounded-md border px-3 text-sm font-medium tabular-nums transition-colors duration-100',
                    tenderedMinor === amount
                      ? 'border-accent bg-accent-tint text-accent'
                      : 'border-border-strong bg-surface hover:bg-subtle',
                  )}
                >
                  {index === 0 ? 'Exact' : format(amount)}
                </button>
              ))}
            </div>
            <div
              aria-live="polite"
              className={cn(
                'flex items-center justify-between rounded-md px-4 py-3',
                change !== null ? 'bg-accent-tint text-accent' : 'bg-subtle text-fg-secondary',
                tenderedMinor !== null && change === null && 'bg-danger-tint text-danger',
              )}
            >
              <span className="font-medium">
                {tenderedMinor !== null && change === null ? 'Short by' : 'Change due'}
              </span>
              <span className="text-xl font-semibold tabular-nums">
                {tenderedMinor === null
                  ? format(0)
                  : change === null
                    ? format(total - tenderedMinor)
                    : format(change)}
              </span>
            </div>
          </div>
        ) : (
          <p className="rounded-md bg-subtle px-4 py-3 text-fg-secondary">
            Take {format(total)} by {method === 'card' ? 'card' : 'bank transfer'}, then complete
            the sale.
          </p>
        )}

        <div className="flex flex-col gap-1.5">
          <FieldLabel>Customer</FieldLabel>
          <CustomerPicker value={customer} onChange={onCustomer} />
        </div>

        {error && <Alert title={errorTitle(error)}>{errorText(error)}</Alert>}
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="lg" loading={pending} disabled={!cashReady}>
          Complete sale
          <Kbd className="hidden border-on-accent/30 bg-on-accent/10 text-on-accent shadow-none md:inline-flex">
            Enter
          </Kbd>
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * Take payment. Prices are re-checked by the server; if something changed (stock, price)
 * the dialog stays open with the reason and the cart updates underneath it.
 */
export function CheckoutDialog({ open, onOpenChange, pending, onCloseAutoFocus, ...props }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent
        title="Take payment"
        size="md"
        onCloseAutoFocus={onCloseAutoFocus}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <CheckoutForm {...props} pending={pending} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
