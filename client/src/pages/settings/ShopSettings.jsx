import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ImageUp, Trash2 } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useBlocker } from 'react-router';
import { z } from 'zod';
import { CURRENCIES } from '@tillbook/shared/constants';
import { currencyDigits } from '@tillbook/shared/money';
import { computeSale } from '@tillbook/shared/sale';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field } from '@/components/ui/Field';
import { Input, InputGroup, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { toast } from '@/components/ui/Toast';
import { Receipt80 } from '@/features/receipts/Receipt80';
import { prepareLogo } from '@/features/settings/logo';
import { settingsQuery, useUpdateSettings } from '@/features/settings/api';
import { applyServerErrors } from '@/lib/forms';

const CURRENCY_OPTIONS = CURRENCIES.map((c) => ({
  value: c.code,
  label: `${c.code} · ${c.label}`,
}));

// Text inputs keep strings; numbers are converted (and checked) on submit.
const formSchema = z.object({
  shopName: z
    .string()
    .trim()
    .min(2, 'Enter at least 2 characters')
    .max(60, 'Use at most 60 characters'),
  address: z.string().max(200, 'Use at most 200 characters'),
  phone: z.string().max(30, 'Use at most 30 characters'),
  logoUrl: z.string(),
  currency: z.string(),
  taxRate: z
    .string()
    .trim()
    .refine(
      (v) => /^\d{1,2}(\.\d{1,2})?$/.test(v || '0') && Number(v || 0) <= 30,
      'Use 0–30 with at most 2 decimals',
    ),
  receiptFooter: z.string().max(300, 'Use at most 300 characters'),
  defaultReorderLevel: z
    .string()
    .trim()
    .refine((v) => /^\d{1,6}$/.test(v), 'Use a whole number'),
});

const toForm = (s) => ({
  shopName: s.shopName,
  address: s.address,
  phone: s.phone,
  logoUrl: s.logoUrl,
  currency: s.currency,
  taxRate: String(s.taxRate),
  receiptFooter: s.receiptFooter,
  defaultReorderLevel: String(s.defaultReorderLevel),
});

const fromForm = (v) => ({
  shopName: v.shopName.trim(),
  address: v.address.trim(),
  phone: v.phone.trim(),
  logoUrl: v.logoUrl,
  currency: v.currency,
  taxRate: Number(v.taxRate || 0),
  receiptFooter: v.receiptFooter.trim(),
  defaultReorderLevel: Number(v.defaultReorderLevel),
});

/** A made-up sale so the preview shows how real receipts will look with these settings. */
function sampleSale(taxRate) {
  const items = [
    { product: 'a', name: 'USB-C to USB-C cable 1m', quantity: 2, unitPrice: 899 },
    { product: 'b', name: '65W GaN wall charger', quantity: 1, unitPrice: 4499 },
  ];
  const totals = computeSale({ lines: items, taxRate });
  return {
    invoiceNo: 'INV-000123',
    createdAt: new Date().toISOString(),
    cashier: { name: 'Daniel Reyes' },
    customer: null,
    lines: items.map((l, i) => ({
      ...l,
      lineDiscount: 0,
      discount: null,
      lineTotal: totals.lines[i].lineTotal,
    })),
    subtotal: totals.subtotal,
    lineDiscountTotal: 0,
    cartDiscountAmount: 0,
    cartDiscount: null,
    taxRate,
    taxTotal: totals.taxTotal,
    total: totals.total,
    paymentMethod: 'cash',
    amountTendered: Math.ceil(totals.total / 1000) * 1000,
    change: Math.ceil(totals.total / 1000) * 1000 - totals.total,
    itemCount: totals.itemCount,
  };
}

function LogoField({ value, onChange }) {
  const input = useRef(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const choose = async (file) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await prepareLogo(file));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Field
      label="Logo"
      error={error}
      hint="PNG or JPEG. Resized to fit receipts and invoices; shown in black and white on receipts."
    >
      <div className="flex items-center gap-3">
        <div className="grid h-16 w-40 shrink-0 place-items-center overflow-hidden rounded-md border border-dashed border-border-strong bg-subtle">
          {value ? (
            <img src={value} alt="Shop logo" className="max-h-14 max-w-36 object-contain" />
          ) : (
            <span className="text-sm text-fg-muted">No logo</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => input.current?.click()} loading={busy}>
            <ImageUp strokeWidth={1.75} />
            {value ? 'Replace' : 'Upload logo'}
          </Button>
          {value && (
            <Button variant="danger-ghost" onClick={() => onChange('')}>
              <Trash2 strokeWidth={1.75} />
              Remove
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label="Choose a logo image"
          tabIndex={-1}
          onChange={(e) => {
            choose(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
    </Field>
  );
}

function SettingsForm({ settings }) {
  const update = useUpdateSettings();
  const form = useForm({ resolver: zodResolver(formSchema), defaultValues: toForm(settings) });
  const { errors, isDirty, dirtyFields } = form.formState;
  const watched = useWatch({ control: form.control });
  const currencyChanged = watched.currency !== settings.currency;
  const decimalsChange =
    currencyChanged && currencyDigits(watched.currency) !== currencyDigits(settings.currency);

  // Ask before leaving with unsaved changes (links and browser navigation).
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const onSubmit = form.handleSubmit((values) => {
    const all = fromForm(values);
    // Send only what changed: the server logs exactly those fields.
    const changed = Object.fromEntries(Object.keys(dirtyFields).map((key) => [key, all[key]]));
    update.mutate(changed, {
      onSuccess: (saved) => {
        form.reset(toForm(saved));
        toast.success('Settings saved', { description: 'New receipts and invoices use them now.' });
      },
      onError: (err) => applyServerErrors(form, err),
    });
  });

  const preview = {
    ...settings,
    shopName: watched.shopName || settings.shopName,
    address: watched.address,
    phone: watched.phone,
    logoUrl: watched.logoUrl,
    receiptFooter: watched.receiptFooter,
  };
  const previewTax = Number(watched.taxRate) || 0;

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="flex flex-col gap-4">
        {errors.root && <Alert>{errors.root.message}</Alert>}

        <Card>
          <CardHeader title="Shop" description="Printed on receipts and invoices." />
          <div className="flex flex-col gap-4 p-4">
            <Field label="Shop name" required error={errors.shopName?.message}>
              <Input autoComplete="organization" {...form.register('shopName')} />
            </Field>
            <Field
              label="Address"
              error={errors.address?.message}
              hint="Line breaks are kept on receipts."
            >
              <Textarea rows={2} autoComplete="street-address" {...form.register('address')} />
            </Field>
            <Field label="Phone" error={errors.phone?.message}>
              <Input
                type="tel"
                autoComplete="tel"
                className="max-w-64"
                {...form.register('phone')}
              />
            </Field>
            <Controller
              control={form.control}
              name="logoUrl"
              render={({ field }) => (
                <LogoField value={field.value} onChange={(v) => field.onChange(v)} />
              )}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Money and tax" />
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Field
              label="Currency"
              error={errors.currency?.message}
              hint={
                decimalsChange
                  ? 'This currency has a different number of decimals. It can only be chosen before any product has a price.'
                  : 'Used for every price, receipt, invoice and report.'
              }
            >
              <Controller
                control={form.control}
                name="currency"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    options={CURRENCY_OPTIONS}
                  />
                )}
              />
            </Field>
            <Field
              label="Tax rate"
              error={errors.taxRate?.message}
              hint="Added on top of prices at checkout. 0 for no tax."
            >
              <InputGroup
                inputMode="decimal"
                trailing="%"
                className="max-w-32"
                inputClassName="text-right tabular-nums"
                {...form.register('taxRate')}
              />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Receipts" />
          <div className="p-4">
            <Field
              label="Footer text"
              error={errors.receiptFooter?.message}
              hint="Return policy, opening hours, a thank you."
            >
              <Textarea rows={3} {...form.register('receiptFooter')} />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Products" />
          <div className="p-4">
            <Field
              label="Default reorder level"
              error={errors.defaultReorderLevel?.message}
              hint="New products and imports get this unless you set one. Stock at or below it shows as low."
            >
              <Input
                inputMode="numeric"
                className="max-w-32 text-right tabular-nums"
                {...form.register('defaultReorderLevel')}
              />
            </Field>
          </div>
        </Card>

        <div className="sticky bottom-0 -mx-1 flex items-center justify-end gap-2 border-t border-border bg-bg px-1 py-3">
          {isDirty && (
            <span className="mr-auto text-sm text-fg-muted">You have unsaved changes.</span>
          )}
          <Button
            variant="ghost"
            disabled={!isDirty || update.isPending}
            onClick={() => form.reset(toForm(settings))}
          >
            Discard
          </Button>
          <Button type="submit" variant="primary" disabled={!isDirty} loading={update.isPending}>
            Save changes
          </Button>
        </div>
      </div>

      <aside aria-label="Receipt preview" className="flex flex-col gap-2 lg:sticky lg:top-4">
        <p className="text-sm font-medium text-fg-secondary">Receipt preview</p>
        <div className="w-fit shadow-popover ring-1 ring-border">
          <Receipt80 sale={sampleSale(previewTax)} settings={preview} />
        </div>
        {currencyChanged && (
          <p className="max-w-[80mm] text-xs text-fg-muted">
            The preview shows amounts in {settings.currency} until you save.
          </p>
        )}
      </aside>

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => !open && blocker.reset?.()}
        title="Leave without saving?"
        description="Your changes to the shop settings will be lost."
        confirmLabel="Leave"
        onConfirm={() => blocker.proceed?.()}
      />
    </form>
  );
}

export default function ShopSettings() {
  const settings = useQuery(settingsQuery);
  if (settings.isError)
    return <Alert title="Settings couldn’t be loaded">{settings.error.message}</Alert>;
  if (!settings.data) {
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
        <Skeleton className="h-[640px] rounded-lg" />
        <Skeleton className="h-[480px] w-[80mm] rounded-lg" />
      </div>
    );
  }
  return <SettingsForm settings={settings.data} />;
}
