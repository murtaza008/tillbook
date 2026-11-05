import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { marginPercent, parseMoney, toMajorString } from '@tillbook/shared/money';
import { productSchema } from '@tillbook/shared/schemas';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Checkbox';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
} from '@/components/ui/Dialog';
import { Field, FieldLabel } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { Select } from '@/components/ui/Select';
import { toast } from '@/components/ui/Toast';
import { useMoney } from '@/hooks/useMoney';
import { formatPercent } from '@/lib/format';
import { applyServerErrors } from '@/lib/forms';
import { brandsQuery, categoriesQuery, useSaveProduct } from './api';

const DEFAULT_REORDER_LEVEL = 5; // From Settings in phase 10.

/** Form keeps text as typed; on submit it becomes the API payload and is checked by the shared schema. */
function formSchema(digits) {
  return z
    .object({
      name: z.string(),
      sku: z.string(),
      barcode: z.string(),
      category: z.string(),
      brand: z.string(),
      buyingPrice: z.string(),
      sellingPrice: z.string(),
      reorderLevel: z.string(),
      active: z.boolean(),
    })
    .transform((v) => ({
      ...v,
      buyingPrice: parseMoney(v.buyingPrice, digits) ?? undefined,
      sellingPrice: parseMoney(v.sellingPrice, digits) ?? undefined,
      reorderLevel: v.reorderLevel.trim() === '' ? undefined : Number(v.reorderLevel),
    }))
    .pipe(productSchema);
}

function defaults(product, digits) {
  if (!product) {
    return {
      name: '',
      sku: '',
      barcode: '',
      category: '',
      brand: '',
      buyingPrice: '',
      sellingPrice: '',
      reorderLevel: String(DEFAULT_REORDER_LEVEL),
      active: true,
    };
  }
  return {
    name: product.name,
    sku: product.sku,
    barcode: product.barcode ?? '',
    category: product.category?.id ?? '',
    brand: product.brand ?? '',
    buyingPrice: toMajorString(product.buyingPrice, digits),
    sellingPrice: toMajorString(product.sellingPrice, digits),
    reorderLevel: String(product.reorderLevel),
    active: product.active,
  };
}

function MarginHint({ control, digits }) {
  const [buying, selling] = useWatch({ control, name: ['buyingPrice', 'sellingPrice'] });
  const cost = parseMoney(buying, digits);
  const price = parseMoney(selling, digits);
  if (cost === null || price === null || price === 0) {
    return <p className="text-sm text-fg-muted">Margin appears once both prices are set.</p>;
  }
  const margin = formatPercent(marginPercent(price, cost));
  if (price < cost) {
    return (
      <p className="text-sm text-warning">
        Selling below cost: every sale loses money ({margin} margin).
      </p>
    );
  }
  return (
    <p className="text-sm text-fg-secondary">
      Margin <span className="font-medium text-fg tabular-nums">{margin}</span> of the selling
      price.
    </p>
  );
}

function ProductForm({ product, dirtyRef, onDone, onManageCategories }) {
  const { digits } = useMoney();
  const save = useSaveProduct();
  const categories = useQuery(categoriesQuery);
  const brands = useQuery(brandsQuery);
  const editing = Boolean(product);

  const form = useForm({
    resolver: zodResolver(formSchema(digits)),
    defaultValues: defaults(product, digits),
  });
  const { errors, isDirty } = form.formState;
  useEffect(() => {
    dirtyRef.current = isDirty && !save.isSuccess;
  }, [dirtyRef, isDirty, save.isSuccess]);

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(
      { id: product?.id, values },
      {
        onSuccess: (saved) => {
          toast.success(editing ? 'Product saved' : 'Product added', { description: saved.name });
          onDone(saved);
        },
        onError: (err) => applyServerErrors(form, err),
      },
    ),
  );

  const categoryOptions = (categories.data ?? []).map((c) => ({ value: c.id, label: c.name }));
  const noCategories = categories.isSuccess && categoryOptions.length === 0;

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
        {errors.root && <Alert className="sm:col-span-2">{errors.root.message}</Alert>}

        <Field label="Name" required error={errors.name?.message} className="sm:col-span-2">
          <Input autoFocus autoComplete="off" {...form.register('name')} />
        </Field>

        <Field label="SKU" required error={errors.sku?.message} hint="Your own product code.">
          <Input
            autoComplete="off"
            spellCheck={false}
            className="font-mono uppercase"
            {...form.register('sku')}
          />
        </Field>
        <Field label="Barcode" error={errors.barcode?.message} hint="Scan it or type it. Optional.">
          <Input
            autoComplete="off"
            spellCheck={false}
            inputMode="numeric"
            className="font-mono"
            {...form.register('barcode')}
          />
        </Field>

        <Field
          label="Category"
          required
          error={errors.category?.message}
          hint={
            noCategories ? (
              <>
                No categories yet.{' '}
                <button
                  type="button"
                  className="text-accent underline"
                  onClick={onManageCategories}
                >
                  Add one
                </button>
              </>
            ) : undefined
          }
        >
          <Controller
            control={form.control}
            name="category"
            render={({ field }) => (
              <Select
                value={field.value || undefined}
                onValueChange={field.onChange}
                options={categoryOptions}
                placeholder={categories.isPending ? 'Loading…' : 'Choose a category'}
              />
            )}
          />
        </Field>
        <Field label="Brand" error={errors.brand?.message}>
          <Input list="brand-options" autoComplete="off" {...form.register('brand')} />
        </Field>
        <datalist id="brand-options">
          {(brands.data ?? []).map((brand) => (
            <option key={brand} value={brand} />
          ))}
        </datalist>

        <Field label="Selling price" required error={errors.sellingPrice?.message}>
          <Controller
            control={form.control}
            name="sellingPrice"
            render={({ field }) => <MoneyInput placeholder="0.00" {...field} />}
          />
        </Field>
        <Field
          label="Buying price"
          required
          error={errors.buyingPrice?.message}
          hint="Only admins see this."
        >
          <Controller
            control={form.control}
            name="buyingPrice"
            render={({ field }) => <MoneyInput placeholder="0.00" {...field} />}
          />
        </Field>
        <div className="-mt-1 sm:col-span-2">
          <MarginHint control={form.control} digits={digits} />
        </div>

        <Field
          label="Reorder level"
          required
          error={errors.reorderLevel?.message}
          hint="Flagged as low stock at or below this."
        >
          <Input
            inputMode="numeric"
            className="text-right tabular-nums"
            {...form.register('reorderLevel')}
          />
        </Field>
        <div className="flex items-start justify-between gap-4 rounded-md border border-border px-3 py-2.5 sm:mt-6">
          <div className="flex flex-col">
            <FieldLabel htmlFor="product-active" className="text-base text-fg">
              Active
            </FieldLabel>
            <span className="text-sm text-fg-muted">Inactive products are hidden from POS.</span>
          </div>
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <Switch id="product-active" checked={field.value} onCheckedChange={field.onChange} />
            )}
          />
        </div>

        {!editing && (
          <p className="text-sm text-fg-muted sm:col-span-2">
            New products start with 0 in stock. Receive stock to add quantity.
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="ghost">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={save.isPending}>
          {editing ? 'Save changes' : 'Add product'}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Add/edit product. Closing with unsaved changes asks before discarding them. */
export function ProductFormDialog({ open, onOpenChange, product, onSaved, onManageCategories }) {
  const dirtyRef = useRef(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const requestClose = (next) => {
    if (!next && dirtyRef.current) setConfirmDiscard(true);
    else onOpenChange(next);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={requestClose}>
        <DialogContent
          size="lg"
          title={product ? `Edit ${product.name}` : 'Add product'}
          description={
            product ? product.sku : 'Add an item you sell. You can import a spreadsheet later.'
          }
        >
          {open && (
            <ProductForm
              key={product?.id ?? 'new'}
              product={product}
              dirtyRef={dirtyRef}
              onManageCategories={onManageCategories}
              onDone={(saved) => {
                dirtyRef.current = false;
                onOpenChange(false);
                onSaved?.(saved);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="Discard changes?"
        description="The changes you made to this product will be lost."
        confirmLabel="Discard"
        onConfirm={() => {
          dirtyRef.current = false;
          setConfirmDiscard(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
