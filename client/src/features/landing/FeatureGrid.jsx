import { FileSpreadsheet, Keyboard, Lock, Radio, ScrollText, Undo2 } from 'lucide-react';
import { m } from 'motion/react';
import { cn } from '@/lib/cn';

/* Each card's visual is a small, true-to-life piece of the app, animated in a loop. */

function CostVisual() {
  const row = (who, cost, margin, hidden) => (
    <div className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2.5 text-sm shadow-card sm:gap-3">
      <span className="w-10 shrink-0 text-xs font-medium text-fg-muted sm:w-12">{who}</span>
      <span className="flex-1 truncate font-medium">Braided USB-C cable 2m</span>
      <span className="tabular-nums">$17.99</span>
      {hidden ? (
        <span className="flex shrink-0 items-center justify-end gap-1.5 text-fg-muted sm:w-28">
          <Lock size={13} strokeWidth={2} aria-hidden="true" />
          Admin only
        </span>
      ) : (
        <span className="shrink-0 text-right text-fg-secondary tabular-nums sm:w-28">
          {cost} · <span className="text-accent">{margin}</span>
        </span>
      )}
    </div>
  );
  return (
    <div className="flex flex-col gap-2">
      {row('Admin', '$8.40', '53%')}
      {row('Staff', null, null, true)}
    </div>
  );
}

const LEDGER = [
  ['Sale', 'INV-001802', '−1', 'text-fg'],
  ['Delivery', 'SI-000118', '+24', 'text-accent'],
  ['Return', 'RET-000067', '+1', 'text-accent'],
  ['Damaged', 'Dropped in store', '−2', 'text-danger'],
  ['Sale', 'INV-001803', '−3', 'text-fg'],
  ['Count', 'Weekly count', '+1', 'text-accent'],
];

function LedgerVisual() {
  const rows = [...LEDGER, ...LEDGER];
  return (
    <div className="relative h-40 overflow-hidden rounded-md border border-border bg-surface [mask-image:linear-gradient(to_bottom,transparent,black_18%,black_82%,transparent)] shadow-card">
      <ul className="animate-[marquee-up_14s_linear_infinite]">
        {rows.map(([kind, ref, qty, tone], i) => (
          <li
            key={i}
            className="flex items-center gap-3 border-b border-border px-3 py-2 text-sm last:border-b-0"
          >
            <span className="w-16 text-fg-muted">{kind}</span>
            <span className="flex-1 truncate font-mono text-xs text-fg-secondary">{ref}</span>
            <span className={cn('font-medium tabular-nums', tone)}>{qty}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LiveVisual() {
  return (
    <div className="relative grid h-40 grid-cols-2 gap-3">
      {['Till 1', 'Dashboard'].map((name, i) => (
        <div
          key={name}
          className="relative overflow-hidden rounded-md border border-border bg-surface p-3 shadow-card"
        >
          <div className="flex items-center gap-1.5 text-xs text-fg-muted">
            <span className="size-1.5 animate-pulse-dot rounded-full bg-accent text-accent" />
            {name}
          </div>
          <div className="mt-3 flex flex-col gap-1.5" aria-hidden="true">
            <span className="h-2 w-3/4 rounded-sm bg-subtle" />
            <span className="h-2 w-1/2 rounded-sm bg-subtle" />
            <span className="h-2 w-2/3 rounded-sm bg-subtle" />
          </div>
          {i === 1 && (
            <div className="absolute inset-x-2 bottom-2 animate-[toast-loop_4s_var(--ease-out-expo)_infinite] rounded-md border border-border bg-raised px-2.5 py-1.5 text-xs shadow-popover">
              <div className="font-medium">New sale INV-001803</div>
              <div className="text-fg-muted tabular-nums">3 items · $54.97</div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function ImportVisual() {
  const rows = [
    ['CBL-021', 'USB-C cable 1m', 'New', 'bg-accent-tint text-accent'],
    ['CHG-004', '65W GaN charger', 'Update', 'bg-info-tint text-info'],
    ['CBL-021', 'USB-C cable 1m', 'Duplicate SKU', 'bg-danger-tint text-danger'],
  ];
  return (
    <div className="overflow-hidden rounded-md border border-border bg-surface shadow-card">
      {rows.map(([sku, name, badge, tone], i) => (
        <m.div
          key={i}
          initial={{ opacity: 0, x: -12 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.3 + i * 0.15, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center gap-3 border-b border-border px-3 py-2 text-sm last:border-b-0"
        >
          <span className="font-mono text-xs text-fg-muted">{sku}</span>
          <span className="flex-1 truncate">{name}</span>
          <span className={cn('rounded-sm px-1.5 text-xs leading-5 font-medium', tone)}>
            {badge}
          </span>
        </m.div>
      ))}
    </div>
  );
}

function KeysVisual() {
  const keys = [
    ['F2', 'search'],
    ['Enter', 'add'],
    ['+', 'quantity'],
    ['F4', 'discount'],
    ['F9', 'charge'],
  ];
  return (
    <div className="flex flex-wrap items-end gap-2.5">
      {keys.map(([key, label], i) => (
        <span key={key} className="flex flex-col items-center gap-1.5">
          <kbd
            className="grid h-10 min-w-10 animate-[key-press_5s_ease-out_infinite] place-items-center rounded-md border border-border-strong px-2.5 font-mono text-sm font-medium"
            style={{ animationDelay: `${i * 0.9}s` }}
          >
            {key}
          </kbd>
          <span className="text-xs text-fg-muted">{label}</span>
        </span>
      ))}
    </div>
  );
}

function ReturnVisual() {
  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3 shadow-card">
      {[
        ['Clear case, Pixel 9', 2, 2],
        ['20W USB-C charger', 1, 0],
      ].map(([name, sold, back]) => (
        <div key={name} className="flex items-center gap-3 text-sm">
          <span className="flex-1 truncate">{name}</span>
          <span className="text-fg-muted tabular-nums">sold {sold}</span>
          <span className="flex items-center overflow-hidden rounded-md border border-border-strong">
            <span className="px-2 text-fg-muted">−</span>
            <span className="h-6 w-7 overflow-hidden border-x border-border-strong text-center tabular-nums">
              <span
                className={cn(
                  'flex flex-col leading-6',
                  back === sold &&
                    'animate-[count-tick_3s_var(--ease-out-expo)_infinite_alternate]',
                )}
              >
                <span>{back === sold ? sold - 1 : back}</span>
                <span>{back}</span>
              </span>
            </span>
            <span className={cn('px-2', back === sold ? 'text-fg-faint' : 'text-fg-muted')}>+</span>
          </span>
        </div>
      ))}
      <p className="text-xs text-fg-muted">The maximum is what was sold, minus earlier returns.</p>
    </div>
  );
}

const FEATURES = [
  {
    icon: Lock,
    title: 'Staff see prices, never cost',
    text: 'Cost, profit and margin are removed on the server for staff, on every page, export and live update. Not hidden in the UI: never sent.',
    visual: CostVisual,
    span: 'lg:col-span-4',
  },
  {
    icon: ScrollText,
    title: 'Every unit has a paper trail',
    text: 'Sales, returns, deliveries and damage all write to one stock ledger, with who did it and why.',
    visual: LedgerVisual,
    span: 'lg:col-span-2',
  },
  {
    icon: Radio,
    title: 'Live on every till',
    text: 'A sale on one till updates stock and the dashboard everywhere, within seconds.',
    visual: LiveVisual,
    span: 'lg:col-span-2',
  },
  {
    icon: FileSpreadsheet,
    title: 'Import a spreadsheet, safely',
    text: 'Map the columns, then check a preview of new, updated and invalid rows before anything is saved. Duplicate SKUs are caught.',
    visual: ImportVisual,
    span: 'lg:col-span-4',
  },
  {
    icon: Keyboard,
    title: 'Made for the keyboard',
    text: 'A cashier never has to reach for the mouse. Every page is also reachable from Ctrl+K.',
    visual: KeysVisual,
    span: 'lg:col-span-3',
  },
  {
    icon: Undo2,
    title: 'Returns that add up',
    text: 'A return starts from the invoice, can never exceed what was sold, and refunds exactly what was paid.',
    visual: ReturnVisual,
    span: 'lg:col-span-3',
  },
];

export function FeatureGrid() {
  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className="scroll-mt-14 border-y border-border bg-surface py-24 md:py-32"
    >
      <div className="mx-auto max-w-[1240px] px-4 md:px-6">
        <m.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.6 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="flex max-w-2xl flex-col gap-3"
        >
          <span className="font-mono text-sm text-accent">Details that matter at the counter</span>
          <h2
            id="features-title"
            className="text-2xl font-semibold md:text-[2.5rem] md:leading-tight"
          >
            Built like a real shop depends on it
          </h2>
        </m.div>

        <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-6">
          {FEATURES.map(({ icon: Icon, title, text, visual: Visual, span }, i) => (
            <m.article
              key={title}
              initial={{ opacity: 0, y: 32 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.8, delay: (i % 3) * 0.08, ease: [0.16, 1, 0.3, 1] }}
              className={cn(
                'group flex flex-col justify-between gap-6 rounded-xl border border-border bg-bg p-5 transition-[border-color,box-shadow,translate] duration-300 ease-out-expo hover:-translate-y-1 hover:border-border-strong hover:shadow-lift sm:p-6',
                span,
              )}
            >
              <div className="flex flex-col gap-2">
                <span className="grid size-9 place-items-center rounded-lg border border-border bg-surface text-accent shadow-card transition-transform duration-300 ease-out-expo group-hover:scale-110">
                  <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <h3 className="mt-2 text-lg font-semibold">{title}</h3>
                <p className="text-base leading-relaxed text-fg-secondary">{text}</p>
              </div>
              <div aria-hidden="true">
                <Visual />
              </div>
            </m.article>
          ))}
        </div>
      </div>
    </section>
  );
}
