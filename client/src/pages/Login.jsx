import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, ShieldCheck, Store } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { loginSchema } from '@tillbook/shared/schemas';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Field, FieldLabel } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Spinner } from '@/components/ui/Spinner';
import { useDemoLogin, useLogin } from '@/features/auth/api';
import { applyServerErrors } from '@/lib/forms';
import { cn } from '@/lib/cn';
import { PageTitle } from '@/components/ui/PageTitle';

const DEMO_ROLES = [
  {
    role: 'admin',
    title: 'Try as Admin',
    description: 'Everything: stock, cost prices, profit, reports and users.',
    icon: ShieldCheck,
  },
  {
    role: 'staff',
    title: 'Try as Staff',
    description: 'Sells and processes returns. Never sees cost or profit.',
    icon: Store,
  },
];

function DemoButton({ item, pending, disabled, onClick }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={pending || undefined}
      className={cn(
        'group flex w-full items-start gap-3 rounded-lg border border-border-strong bg-surface p-3 text-left',
        'transition-[border-color,background-color] duration-150 hover:border-accent hover:bg-accent-tint/40',
        'disabled:pointer-events-none disabled:opacity-60',
      )}
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-subtle text-fg-secondary group-hover:bg-accent-tint group-hover:text-accent">
        <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-1.5 font-medium text-fg">
          {item.title}
          {pending ? (
            <Spinner className="size-3.5 text-accent" label="Signing in" />
          ) : (
            <ArrowRight
              size={14}
              strokeWidth={1.75}
              aria-hidden="true"
              className="text-fg-faint transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent"
            />
          )}
        </span>
        <span className="text-sm text-fg-muted">{item.description}</span>
      </span>
    </button>
  );
}

const RECEIPT_LINES = [
  ['USB-C to USB-C cable 1m', '2 × 8.99', '17.98'],
  ['65W GaN charger, 2 ports', '1 × 44.99', '44.99'],
  ['Tempered glass protector', '1 × 12.50', '12.50'],
];

/** Quiet product hint on wide screens: the 80mm receipt the POS prints. */
function ReceiptPreview() {
  return (
    <div className="w-[300px] rotate-[-1.5deg] rounded-sm border border-border bg-surface px-6 py-7 font-mono text-[12px] leading-5 text-fg-secondary shadow-popover">
      <p className="text-center font-medium text-fg">NORTHSIDE ELECTRONICS</p>
      <p className="text-center">14 Market Street</p>
      <div className="my-3 border-t border-dashed border-border-strong" />
      <div className="flex justify-between">
        <span>INV-000318</span>
        <span>Cashier: Daniel</span>
      </div>
      <div className="my-3 border-t border-dashed border-border-strong" />
      {RECEIPT_LINES.map(([name, qty, total]) => (
        <div key={name} className="mb-1.5">
          <p className="text-fg">{name}</p>
          <div className="flex justify-between">
            <span>{qty}</span>
            <span className="tabular-nums">{total}</span>
          </div>
        </div>
      ))}
      <div className="my-3 border-t border-dashed border-border-strong" />
      <div className="flex justify-between">
        <span>Discount</span>
        <span className="tabular-nums">-5.00</span>
      </div>
      <div className="flex justify-between font-medium text-fg">
        <span>TOTAL</span>
        <span className="tabular-nums">70.47</span>
      </div>
      <div className="flex justify-between">
        <span>Cash</span>
        <span className="tabular-nums">80.00</span>
      </div>
      <div className="flex justify-between">
        <span>Change</span>
        <span className="tabular-nums">9.53</span>
      </div>
      <div className="my-3 border-t border-dashed border-border-strong" />
      <p className="text-center">Returns within 14 days with receipt.</p>
    </div>
  );
}

export default function LoginPage() {
  const [search] = useSearchParams();
  const next = search.get('next');
  const login = useLogin({ next });
  const demo = useDemoLogin({ next });
  const busy = login.isPending || demo.isPending;

  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', remember: true },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    demo.reset();
    login.mutate(values, { onError: (err) => applyServerErrors(form, err) });
  });

  return (
    <div className="grid min-h-dvh bg-bg lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <main className="flex flex-col px-6 py-8 sm:px-10">
        <span className="text-md font-semibold tracking-tight">Tillbook</span>

        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center gap-7 py-10">
          <div className="flex flex-col gap-1.5">
            <PageTitle>Sign in</PageTitle>
            <h1 className="text-xl font-semibold">Sign in</h1>
            <p className="text-fg-secondary">
              Use your shop account, or look around with a demo account.
            </p>
          </div>

          <section aria-labelledby="demo-heading" className="flex flex-col gap-2">
            <h2 id="demo-heading" className="sr-only">
              Demo accounts
            </h2>
            {DEMO_ROLES.map((item) => (
              <DemoButton
                key={item.role}
                item={item}
                disabled={busy}
                pending={demo.isPending && demo.variables === item.role}
                onClick={() => {
                  login.reset();
                  form.clearErrors('root');
                  demo.mutate(item.role);
                }}
              />
            ))}
            {demo.isError && <Alert>{demo.error.message}</Alert>}
          </section>

          <div className="flex items-center gap-3 text-sm text-fg-muted" aria-hidden="true">
            <span className="h-px flex-1 bg-border" />
            or sign in with email
            <span className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
            {errors.root && <Alert>{errors.root.message}</Alert>}
            <Field label="Email" error={errors.email?.message}>
              <Input
                type="email"
                autoComplete="username"
                inputMode="email"
                autoFocus
                {...form.register('email')}
              />
            </Field>
            <Field label="Password" error={errors.password?.message}>
              <PasswordInput autoComplete="current-password" {...form.register('password')} />
            </Field>
            <div className="flex items-center gap-2">
              <Controller
                control={form.control}
                name="remember"
                render={({ field }) => (
                  <Checkbox
                    id="remember"
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                  />
                )}
              />
              <FieldLabel htmlFor="remember" className="font-normal text-fg-secondary">
                Keep me signed in for 7 days
              </FieldLabel>
            </div>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={login.isPending}
              disabled={busy}
            >
              Sign in
            </Button>
          </form>
        </div>

        <p className="text-sm text-fg-muted">A portfolio project. Demo data resets every day.</p>
      </main>

      <aside
        aria-hidden="true"
        className="hidden items-center justify-center border-l border-border bg-subtle lg:flex"
      >
        <div className="flex flex-col items-center gap-6">
          <ReceiptPreview />
          <p className="max-w-[300px] text-center text-sm text-fg-muted">
            Every sale prints an 80mm receipt and keeps the cost it was sold at, so profit reports
            stay right when prices change.
          </p>
        </div>
      </aside>
    </div>
  );
}
