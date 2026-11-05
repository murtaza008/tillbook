import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { parseMoney, toMajorString } from '@tillbook/shared/money';
import { stockInSchema } from '@tillbook/shared/schemas';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { DialogBody, DialogClose, DialogFooter } from '@/components/ui/Dialog';
import { Field, FieldLabel } from '@/components/ui/Field';
import { FormDialog } from '@/components/ui/FormDialog';
import { Input, Textarea } from '@/components/ui/Input';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { ProductCombobox } from '@/components/ui/ProductCombobox';
import { toast } from '@/components/ui/Toast';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { applyServerErrors } from '@/lib/forms';
import { useReceiveStock } from './api';

function formSchema(digits) {
  return z
    .object({
      supplier: z.string(),
      reference: z.string(),
      note: z.string(),
      updateBuyingPrice: z.boolean(),
      lines: z.array(
        z.object({
          product: z.object({ id: z.string() }).loose(),
          quantity: z.string(),
          unitCost: z.string(),
        }),
      ),
    })
    .transform((v) => ({
      ...v,
      lines: v.lines.map((line) => ({
        product: line.product.id,
        quantity: line.quantity.trim() === '' ? undefined : Number(line.quantity),
        unitCost: parseMoney(line.unitCost, digits) ?? undefined,
      })),
    }))
    .pipe(stockInSchema);
}

/**
 * A pre-filled low-stock product suggests enough to reach twice its reorder level;
 * a scanned product starts at 1.
 */
function suggestedQuantity(product, prefilled) {
  if (!prefilled || !product.reorderLevel) return 1;
  return Math.max(1, product.reorderLevel * 2 - Math.max(0, product.stock));
}

const toLine = (product, digits, prefilled = false) => ({
  product: { id: product.id, name: product.name, sku: product.sku, stock: product.stock },
  quantity: String(suggestedQuantity(product, prefilled)),
  unitCost: product.buyingPrice != null ? toMajorString(product.buyingPrice, digits) : '',
});

function Totals({ control, digits }) {
  const { format } = useMoney();
  const lines = useWatch({ control, name: 'lines' }) ?? [];
  let units = 0;
  let cost = 0;
  for (const line of lines) {
    const qty = Number(line.quantity) || 0;
    units += qty;
    cost += qty * (parseMoney(line.unitCost, digits) ?? 0);
  }
  return (
    <div className="flex items-center justify-end gap-6 text-sm">
      <span className="text-fg-muted">
        {lines.length} product{lines.length === 1 ? '' : 's'} ·{' '}
        <span className="tabular-nums">{units}</span> units
      </span>
      <span>
        <span className="mr-2 text-fg-muted">Total cost</span>
        <span className="text-md font-semibold tabular-nums">{format(cost)}</span>
      </span>
    </div>
  );
}

function LineTotal({ control, index, digits }) {
  const { format } = useMoney();
  const [qty, cost] = useWatch({
    control,
    name: [`lines.${index}.quantity`, `lines.${index}.unitCost`],
  });
  return (
    <span className="tabular-nums">
      {format((Number(qty) || 0) * (parseMoney(cost, digits) ?? 0))}
    </span>
  );
}

function ReceiveForm({ initialProducts, setDirty, onDone }) {
  const { digits } = useMoney();
  const receive = useReceiveStock();
  const form = useForm({
    resolver: zodResolver(formSchema(digits)),
    defaultValues: {
      supplier: '',
      reference: '',
      note: '',
      updateBuyingPrice: true,
      lines: initialProducts.map((p) => toLine(p, digits, true)),
    },
  });
  const lines = useFieldArray({ control: form.control, name: 'lines' });
  const { errors, isDirty } = form.formState;

  useEffect(() => {
    setDirty(isDirty || lines.fields.length > initialProducts.length);
  }, [setDirty, isDirty, lines.fields.length, initialProducts.length]);

  const addProduct = (product) => {
    const existing = form.getValues('lines').findIndex((l) => l.product.id === product.id);
    if (existing >= 0) {
      // Scanning the same item again counts it again.
      const current = Number(form.getValues(`lines.${existing}.quantity`)) || 0;
      form.setValue(`lines.${existing}.quantity`, String(current + 1), { shouldDirty: true });
      return;
    }
    lines.append(toLine(product, digits), { shouldFocus: false });
  };

  const onSubmit = form.handleSubmit((values) =>
    receive.mutate(values, {
      onSuccess: (receipt) => {
        toast.success(`Received ${receipt.totalQuantity} items`, {
          description: `${receipt.number} from ${receipt.supplier}`,
        });
        onDone();
      },
      onError: (err) => applyServerErrors(form, err),
    }),
  );

  const linesError = errors.lines?.message ?? errors.lines?.root?.message;

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="flex flex-col gap-4">
        {errors.root && <Alert>{errors.root.message}</Alert>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Supplier" required error={errors.supplier?.message}>
            <Input
              autoComplete="off"
              autoFocus={initialProducts.length > 0}
              {...form.register('supplier')}
            />
          </Field>
          <Field
            label="Supplier reference"
            hint="Their invoice or delivery number."
            error={errors.reference?.message}
          >
            <Input autoComplete="off" className="font-mono" {...form.register('reference')} />
          </Field>
        </div>

        <div className="flex flex-col gap-2">
          <FieldLabel>Products</FieldLabel>
          <ProductCombobox
            onSelect={addProduct}
            autoFocus={initialProducts.length === 0}
            placeholder="Scan barcodes or search to add products"
          />
          {linesError && (
            <p role="alert" className="text-sm text-danger">
              {linesError}
            </p>
          )}

          {lines.fields.length > 0 && (
            <div className="overflow-hidden rounded-md border border-border">
              <div className="grid grid-cols-[1fr_80px_112px_88px_32px] items-center gap-3 border-b border-border bg-subtle px-3 py-2 text-sm font-medium text-fg-secondary">
                <span>Product</span>
                <span className="text-right">Qty</span>
                <span className="text-right">Unit cost</span>
                <span className="text-right">Total</span>
                <span className="sr-only">Remove</span>
              </div>
              <ul>
                {lines.fields.map((field, index) => {
                  const lineErrors = errors.lines?.[index];
                  const message =
                    lineErrors?.product?.message ??
                    lineErrors?.quantity?.message ??
                    lineErrors?.unitCost?.message;
                  return (
                    <li key={field.id} className="border-b border-border px-3 py-2 last:border-b-0">
                      <div className="grid grid-cols-[1fr_80px_112px_88px_32px] items-center gap-3">
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate">{field.product.name}</span>
                          <span className="truncate text-xs text-fg-muted">
                            <span className="font-mono">{field.product.sku}</span> · now{' '}
                            {field.product.stock} in stock
                          </span>
                        </div>
                        <Input
                          inputMode="numeric"
                          aria-label={`Quantity of ${field.product.name}`}
                          aria-invalid={lineErrors?.quantity ? true : undefined}
                          className="text-right tabular-nums"
                          {...form.register(`lines.${index}.quantity`)}
                        />
                        <Controller
                          control={form.control}
                          name={`lines.${index}.unitCost`}
                          render={({ field: f }) => (
                            <MoneyInput
                              aria-label={`Unit cost of ${field.product.name}`}
                              aria-invalid={lineErrors?.unitCost ? true : undefined}
                              {...f}
                            />
                          )}
                        />
                        <span className="text-right text-sm">
                          <LineTotal control={form.control} index={index} digits={digits} />
                        </span>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove ${field.product.name}`}
                          onClick={() => lines.remove(index)}
                        >
                          <Trash2 strokeWidth={1.75} />
                        </Button>
                      </div>
                      {message && (
                        <p role="alert" className="mt-1 text-sm text-danger">
                          {message}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {lines.fields.length > 0 && <Totals control={form.control} digits={digits} />}
        </div>

        <Field label="Note" error={errors.note?.message}>
          <Textarea rows={2} className="min-h-14" {...form.register('note')} />
        </Field>

        <label className={cn('flex items-start gap-2.5 text-fg-secondary')}>
          <Controller
            control={form.control}
            name="updateBuyingPrice"
            render={({ field }) => (
              <Checkbox
                className="mt-0.5"
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
              />
            )}
          />
          <span>
            Update each product’s buying price to the cost on this delivery
            <span className="block text-sm text-fg-muted">
              Past sales keep the cost they were sold at.
            </span>
          </span>
        </label>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="ghost">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={receive.isPending}>
          Receive stock
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Goods arrive from a supplier. `products` pre-fills lines (e.g. from the low-stock list). */
export function ReceiveStockDialog({ open, onOpenChange, products = [] }) {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title="Receive stock"
      description="Record a delivery. Stock goes up as soon as you save."
      discardDescription="The delivery you entered will be lost."
    >
      {({ setDirty, close }) => (
        <ReceiveForm initialProducts={products} setDirty={setDirty} onDone={close} />
      )}
    </FormDialog>
  );
}
