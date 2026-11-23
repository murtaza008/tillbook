import { useRef } from 'react';
import { Boxes, DatabaseZap, ShieldCheck, Tag } from 'lucide-react';
import { m, useInView } from 'motion/react';
import { LogoMark } from '@/components/brand/Logo';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { DemoButtons } from './Hero';

const ease = [0.16, 1, 0.3, 1];

/** True numbers about the demo shop, counted up when they come into view. */
const NUMBERS = [
  [115, 'products', 'in 8 categories'],
  [90, 'days of history', 'that always ends today'],
  [1700, 'sales and counting', 'with returns and discounts'],
  [2, 'roles', 'admin and staff, cost hidden from staff'],
];

export function DemoNumbers() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  return (
    <section aria-label="The demo shop in numbers" className="py-20 md:py-24">
      <dl
        ref={ref}
        className="mx-auto grid max-w-[1240px] grid-cols-2 gap-x-6 gap-y-10 px-4 md:px-6 lg:grid-cols-4"
      >
        {NUMBERS.map(([value, label, note], i) => (
          <m.div
            key={label}
            initial={{ opacity: 0, y: 20 }}
            animate={inView ? { opacity: 1, y: 0 } : undefined}
            transition={{ duration: 0.7, delay: i * 0.1, ease }}
            className="flex flex-col gap-1 border-l border-border pl-5"
          >
            <dt className="order-2 text-md font-medium">{label}</dt>
            <dd className="order-1 text-[2.75rem] leading-none font-semibold tracking-tight">
              <AnimatedNumber
                value={inView ? value : 0}
                duration={1600}
                format={(n) => `${n.toLocaleString('en-US')}${value >= 1000 ? '+' : ''}`}
              />
            </dd>
            <dd className="order-3 text-sm text-fg-muted">{note}</dd>
          </m.div>
        ))}
      </dl>
    </section>
  );
}

const DECISIONS = [
  {
    icon: Boxes,
    title: 'A stock ledger, not a number',
    text: 'All stock changes go through one function, inside the same transaction as the sale or delivery. The cached count can always be rebuilt from the ledger.',
  },
  {
    icon: Tag,
    title: 'Sales snapshot their cost',
    text: 'Each line stores the buying price on the day, so profit never changes when a price does. Money is integer cents, with one sale-maths module shared by the till and the server.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-aware serializers',
    text: 'Every response passes through a serializer that drops cost fields for staff. An API test calls every staff endpoint and fails if any cost appears anywhere.',
  },
  {
    icon: DatabaseZap,
    title: 'Transactions where money moves',
    text: 'Stock, the invoice number, the sale and its ledger rows commit together or not at all. A retried checkout returns the original sale instead of charging twice.',
  },
];

const STACK = [
  'React 19 + React Compiler',
  'Vite',
  'TanStack Query',
  'Tailwind CSS 4',
  'Radix UI',
  'Three.js',
  'Motion',
  'Node.js',
  'Express 5',
  'MongoDB + Mongoose',
  'Socket.IO',
  'Zod',
  'Vitest',
  'Playwright + axe',
];

export function UnderTheHood() {
  return (
    <section
      id="tech"
      aria-labelledby="tech-title"
      className="scroll-mt-14 border-t border-border bg-surface py-24 md:py-32"
    >
      <div className="mx-auto grid max-w-[1240px] gap-12 px-4 md:px-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <m.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.7, ease }}
          className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start"
        >
          <span className="font-mono text-sm text-accent">Under the hood</span>
          <h2 id="tech-title" className="text-2xl font-semibold md:text-[2.5rem] md:leading-tight">
            The parts you don’t see
          </h2>
          <p className="text-md text-fg-secondary">
            A full-stack JavaScript app with 300 unit and API tests and 37 end-to-end tests,
            including an accessibility scan of every page in both themes.
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {STACK.map((item, i) => (
              <m.li
                key={item}
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.2 + i * 0.03, ease }}
                className="rounded-md border border-border bg-bg px-2.5 py-1 text-sm text-fg-secondary transition-colors duration-200 hover:border-border-strong hover:text-fg"
              >
                {item}
              </m.li>
            ))}
          </ul>
        </m.div>

        <div className="grid gap-4 sm:grid-cols-2">
          {DECISIONS.map(({ icon: Icon, title, text }, i) => (
            <m.article
              key={title}
              initial={{ opacity: 0, y: 32 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.8, delay: (i % 2) * 0.1, ease }}
              className="group flex flex-col gap-3 rounded-xl border border-border bg-bg p-6 transition-[border-color,box-shadow,translate] duration-300 ease-out-expo hover:-translate-y-1 hover:border-border-strong hover:shadow-lift"
            >
              <span className="font-mono text-xs text-fg-muted">0{i + 1}</span>
              <Icon
                size={22}
                strokeWidth={1.5}
                className="text-accent transition-transform duration-300 ease-out-expo group-hover:-rotate-6"
                aria-hidden="true"
              />
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="text-base leading-relaxed text-fg-secondary">{text}</p>
            </m.article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section aria-labelledby="cta-title" className="py-24 md:py-32">
      <m.div
        initial={{ opacity: 0, y: 32, scale: 0.98 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 0.9, ease }}
        className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 text-center"
      >
        <LogoMark size={48} />
        <h2 id="cta-title" className="text-2xl font-semibold md:text-[2.75rem] md:leading-tight">
          Open the shop and look around
        </h2>
        <p className="max-w-xl text-md text-fg-secondary">
          Sell something on the till, return it, and watch the stock and the dashboard change.
          Nothing you do can break it: the demo resets every day.
        </p>
        <DemoButtons className="items-center" />
      </m.div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-[1240px] flex-col gap-2 px-4 py-8 text-base text-fg-muted md:flex-row md:items-center md:justify-between md:px-6">
        <span className="flex items-center gap-2">
          <LogoMark size={20} />
          Tillbook. A portfolio project.
        </span>
        <span>Built with React, Node.js, Express, MongoDB and Socket.IO.</span>
      </div>
    </footer>
  );
}
