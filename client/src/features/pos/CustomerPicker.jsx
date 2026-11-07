import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { ArrowLeft, Plus, Search, UserPlus, UserRound, X } from 'lucide-react';
import { customerSchema } from '@tillbook/shared/schemas';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Spinner } from '@/components/ui/Spinner';
import { useDebounced } from '@/hooks/useDebounced';
import { cn } from '@/lib/cn';
import { customerSearchQuery, useCreateCustomer } from './api';

const looksLikePhone = (value) => /^[\d\s+().-]{3,}$/.test(value.trim());

function zodErrors(error) {
  const out = {};
  for (const issue of error.issues) out[issue.path[0]] ??= issue.message;
  return out;
}

function QuickCreate({ initial, onCreated, onBack }) {
  const [values, setValues] = useState(() =>
    looksLikePhone(initial)
      ? { name: '', phone: initial.trim() }
      : { name: initial.trim(), phone: '' },
  );
  const [errors, setErrors] = useState({});
  const create = useCreateCustomer();

  const submit = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const parsed = customerSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error));
      return;
    }
    setErrors({});
    create.mutate(parsed.data, {
      onSuccess: onCreated,
      onError: (error) => setErrors(error.fields ?? { root: error.message }),
    });
  };

  const set = (key) => (event) => setValues({ ...values, [key]: event.target.value });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 p-3">
      <div className="flex items-center gap-1.5">
        <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Back to search">
          <ArrowLeft strokeWidth={1.75} />
        </Button>
        <p className="font-medium">New customer</p>
      </div>
      <Field label="Name" required error={errors.name}>
        <Input
          autoFocus={!values.name}
          value={values.name}
          onChange={set('name')}
          autoComplete="off"
        />
      </Field>
      <Field label="Phone" error={errors.phone} hint="Optional">
        <Input
          autoFocus={Boolean(values.name) && !values.phone}
          type="tel"
          value={values.phone}
          onChange={set('phone')}
          autoComplete="off"
        />
      </Field>
      {errors.root && <Alert>{errors.root}</Alert>}
      <Button type="submit" variant="primary" loading={create.isPending}>
        Add customer
      </Button>
    </form>
  );
}

/** Optional customer for the sale: search by name or phone, or add one on the spot. */
export function CustomerPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('search');
  const [term, setTerm] = useState('');
  const q = useDebounced(term.trim(), 200);
  const results = useQuery({ ...customerSearchQuery(q), enabled: open && mode === 'search' });
  const items = results.data ?? [];

  const close = () => {
    setOpen(false);
    setMode('search');
    setTerm('');
  };
  const choose = (customer) => {
    onChange({ id: customer.id, name: customer.name, phone: customer.phone ?? '' });
    close();
  };

  if (value) {
    return (
      <div className="flex h-12 items-center gap-3 rounded-md border border-border bg-surface px-3">
        <span className="grid size-7 place-items-center rounded-full bg-accent-tint text-accent">
          <UserRound size={15} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{value.name}</span>
          {value.phone && <span className="truncate text-xs text-fg-muted">{value.phone}</span>}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => onChange(null)}
          aria-label={`Remove ${value.name} from this sale`}
        >
          <X strokeWidth={1.75} />
        </Button>
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <PopoverTrigger asChild>
        <Button variant="secondary" className="h-10 w-full justify-start text-fg-secondary">
          <UserPlus strokeWidth={1.75} />
          Add a customer
          <span className="ml-auto text-sm font-normal text-fg-faint">Optional</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-72 p-0" align="start">
        {mode === 'create' ? (
          <QuickCreate initial={term} onCreated={choose} onBack={() => setMode('search')} />
        ) : (
          <Command shouldFilter={false} loop>
            <div className="relative border-b border-border">
              <Search
                size={16}
                strokeWidth={1.75}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted"
              />
              <Command.Input
                autoFocus
                value={term}
                onValueChange={setTerm}
                placeholder="Search by name or phone"
                aria-label="Search customers"
                className="h-10 w-full bg-transparent pr-9 pl-9 outline-none placeholder:text-fg-faint"
              />
              {results.isFetching && (
                <Spinner className="absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-fg-muted" />
              )}
            </div>
            <Command.List className="max-h-64 scrollbar-thin overflow-y-auto p-1">
              {!results.isPending && items.length === 0 && (
                <p className="px-2 py-3 text-center text-sm text-fg-muted">
                  {q ? `No customer matches “${q}”.` : 'No customers yet.'}
                </p>
              )}
              {items.map((customer) => (
                <Command.Item
                  key={customer.id}
                  value={customer.id}
                  onSelect={() => choose(customer)}
                  className="flex cursor-default items-center justify-between gap-3 rounded-md px-2 py-1.5 outline-none data-[selected=true]:bg-subtle"
                >
                  <span className="truncate">{customer.name}</span>
                  <span className="shrink-0 text-sm text-fg-muted tabular-nums">
                    {customer.phone}
                  </span>
                </Command.Item>
              ))}
              <Command.Item
                value="__create"
                onSelect={() => setMode('create')}
                className={cn(
                  'mt-1 flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-accent outline-none data-[selected=true]:bg-accent-tint',
                  items.length > 0 && 'border-t border-border',
                )}
              >
                <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
                {term.trim() ? `Add “${term.trim()}” as a new customer` : 'Add a new customer'}
              </Command.Item>
            </Command.List>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
}
