import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, X } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { adjustmentSchema } from '@tillbook/shared/schemas';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { DialogBody, DialogClose, DialogFooter } from '@/components/ui/Dialog';
import { Field, FieldLabel } from '@/components/ui/Field';
import { FormDialog } from '@/components/ui/FormDialog';
import { Input, Textarea } from '@/components/ui/Input';
import { ProductCombobox } from '@/components/ui/ProductCombobox';
import { toast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import { applyServerErrors } from '@/lib/forms';
import { useAdjustStock } from './api';

const REASONS = [
  { value: 'damaged', label: 'Damaged', hint: 'Broken or faulty, can’t be sold' },
  { value: 'lost', label: 'Lost', hint: 'Missing or stolen' },
  { value: 'count_correction', label: 'Count correction', hint: 'Shelf count differs' },
];

const formSchema = z
  .object({ reason: z.string(), amount: z.string(), note: z.string(), product: z.string() })
  .transform(({ reason, amount, note, product }) => {
    const n = amount.trim() === '' ? undefined : Number(amount);
    return reason === 'count_correction'
      ? { product, reason, countedQuantity: n, note }
      : { product, reason, quantity: n, note };
  })
  .pipe(adjustmentSchema);

function Preview({ control, stock }) {
  const [reason, amount] = useWatch({ control, name: ['reason', 'amount'] });
  const n = Number(amount);
  if (amount === '' || !Number.isInteger(n) || n < 0) return null;
  const after = reason === 'count_correction' ? n : stock - n;
  const change = after - stock;
  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-md border px-3 py-2 tabular-nums',
        after < 0 ? 'border-danger/25 bg-danger-tint text-danger' : 'border-border bg-subtle',
      )}
    >
      <span className="text-fg-muted">Stock</span>
      <span>{stock}</span>
      <ArrowRight size={14} strokeWidth={1.75} aria-label="becomes" className="text-fg-muted" />
      <span className="font-semibold">{after}</span>
      <span className="ml-auto text-sm text-fg-muted">
        {after < 0
          ? 'More than in stock'
          : change === 0
            ? 'No change'
            : `${change > 0 ? '+' : ''}${change}`}
      </span>
    </div>
  );
}

function AdjustForm({ initialProduct, setDirty, onDone }) {
  const adjust = useAdjustStock();
  const [product, setProduct] = useState(initialProduct ?? null);
  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: { product: initialProduct?.id ?? '', reason: 'damaged', amount: '', note: '' },
  });
  const { errors, isDirty } = form.formState;
  const reason = useWatch({ control: form.control, name: 'reason' });

  useEffect(() => {
    setDirty(isDirty);
  }, [setDirty, isDirty]);

  const choose = (next) => {
    setProduct(next);
    form.setValue('product', next?.id ?? '', { shouldDirty: true, shouldValidate: Boolean(next) });
  };

  const onSubmit = form.handleSubmit((values) =>
    adjust.mutate(values, {
      onSuccess: (movement) => {
        toast.success('Stock adjusted', {
          description: `${product.name}: now ${movement.balanceAfter} in stock`,
        });
        onDone();
      },
      onError: (err) => {
        // Quantity problems (count unchanged, not enough stock) belong under the amount field.
        if (
          err.fields?.countedQuantity ||
          err.fields?.quantity ||
          err.code === 'INSUFFICIENT_STOCK'
        ) {
          form.setError('amount', { message: err.message }, { shouldFocus: true });
        } else {
          applyServerErrors(form, err);
        }
      },
    }),
  );

  const amountError =
    errors.quantity?.message ?? errors.countedQuantity?.message ?? errors.amount?.message;

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="flex flex-col gap-4">
        {errors.root && <Alert>{errors.root.message}</Alert>}

        <div className="flex flex-col gap-1.5">
          <FieldLabel>Product</FieldLabel>
          {product ? (
            <div className="flex items-center gap-3 rounded-md border border-border bg-subtle px-3 py-2">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{product.name}</span>
                <span className="text-sm text-fg-muted">
                  <span className="font-mono">{product.sku}</span> · {product.stock} in stock
                </span>
              </div>
              {!initialProduct && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Choose another product"
                  onClick={() => choose(null)}
                >
                  <X strokeWidth={1.75} />
                </Button>
              )}
            </div>
          ) : (
            <ProductCombobox onSelect={choose} autoFocus />
          )}
          {errors.product && (
            <p role="alert" className="text-sm text-danger">
              {errors.product.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <FieldLabel id="reason-label">Reason</FieldLabel>
          <Controller
            control={form.control}
            name="reason"
            render={({ field }) => (
              <RadioGroup.Root
                aria-labelledby="reason-label"
                value={field.value}
                onValueChange={(value) => {
                  field.onChange(value);
                  form.setValue('amount', '');
                }}
                className="grid grid-cols-1 gap-2 sm:grid-cols-3"
              >
                {REASONS.map((r) => (
                  <RadioGroup.Item
                    key={r.value}
                    value={r.value}
                    className={cn(
                      'flex flex-col items-start gap-0.5 rounded-md border border-border-strong bg-surface px-3 py-2 text-left',
                      'transition-colors duration-150 hover:border-fg-faint',
                      'data-[state=checked]:border-accent data-[state=checked]:bg-accent-tint/50',
                    )}
                  >
                    <span className="font-medium">{r.label}</span>
                    <span className="text-xs text-fg-muted">{r.hint}</span>
                  </RadioGroup.Item>
                ))}
              </RadioGroup.Root>
            )}
          />
        </div>

        <Field
          label={reason === 'count_correction' ? 'Counted on the shelf' : 'Quantity to remove'}
          required
          error={amountError}
        >
          <Input
            inputMode="numeric"
            className="w-32 text-right tabular-nums"
            {...form.register('amount')}
          />
        </Field>

        {product && <Preview control={form.control} stock={product.stock} />}

        <Field label="Note" hint="What happened, for the record." error={errors.note?.message}>
          <Textarea rows={2} className="min-h-14" {...form.register('note')} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="ghost">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={adjust.isPending}>
          Adjust stock
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Manual stock correction with a required reason. Admin only. */
export function AdjustStockDialog({ open, onOpenChange, product }) {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Adjust stock"
      description="Every adjustment is kept in the stock ledger with its reason."
    >
      {({ setDirty, close }) => (
        <AdjustForm initialProduct={product} setDirty={setDirty} onDone={close} />
      )}
    </FormDialog>
  );
}
