import { useLayoutEffect, useRef, useState } from 'react';
import { m, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/theme';

const SCREENS = [
  {
    name: 'dashboard',
    label: 'Dashboard',
    caption:
      'Today against the same weekday last week, 30 days of sales and profit, and what to reorder.',
    alt: 'The Tillbook dashboard: today’s sales and profit against last week, a 30-day sales and profit chart, payment methods, top products and low stock',
  },
  {
    name: 'pos',
    label: 'Point of sale',
    caption: 'Products by category with live stock, a cart with discounts, and checkout on F9.',
    alt: 'The point-of-sale screen: a product grid with category filters and a cart with items and a Charge button',
  },
  {
    name: 'inventory',
    label: 'Inventory',
    caption: 'SKUs, prices, margins and stock levels, with low stock flagged in amber.',
    alt: 'The product list with SKUs, prices, margins and low-stock warnings',
  },
  {
    name: 'reports',
    label: 'Reports',
    caption: 'Net sales, profit and margin by day or month, exportable to Excel.',
    alt: 'The sales report: net sales, profit and margin by day with a chart and totals',
  },
  {
    name: 'returns',
    label: 'Returns',
    caption: 'Returns start from the invoice and can never exceed what was sold.',
    alt: 'An invoice with the return dialog open, choosing how many of each item come back',
  },
];

/** A screenshot frame that tilts toward the pointer, like a card held in the hand. */
function TiltFrame({ children }) {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  const [tilt, setTilt] = useState({ x: 0, y: 0, active: false });

  const onMove = (event) => {
    if (reduced || event.pointerType !== 'mouse') return;
    const rect = ref.current.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x, y, active: true });
  };

  return (
    <div className="[perspective:1600px]">
      <div
        ref={ref}
        onPointerMove={onMove}
        onPointerLeave={() => setTilt({ x: 0, y: 0, active: false })}
        className={cn(
          'relative overflow-hidden rounded-xl border border-border-strong bg-surface shadow-dialog will-change-transform',
          tilt.active
            ? 'transition-transform duration-150 ease-out'
            : 'transition-transform duration-700 ease-out-expo',
        )}
        style={{
          transform: `rotateX(${(-tilt.y * 5).toFixed(2)}deg) rotateY(${(tilt.x * 7).toFixed(2)}deg) translateZ(0)`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function Showcase() {
  const [current, setCurrent] = useState(0);
  const { theme } = useTheme();
  const screen = SCREENS[current];
  const tablist = useRef(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const measure = () => {
      const tab = tablist.current?.querySelectorAll('[role="tab"]')[current];
      if (tab) setIndicator({ left: tab.offsetLeft, width: tab.offsetWidth });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [current]);

  // Arrow keys move between tabs, as screen-reader users expect.
  const onTabKey = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (current + step + SCREENS.length) % SCREENS.length;
    setCurrent(next);
    tablist.current.querySelectorAll('[role="tab"]')[next].focus();
  };

  return (
    <section id="screens" aria-labelledby="screens-title" className="scroll-mt-14 py-24 md:py-32">
      <div className="mx-auto max-w-[1240px] px-4 md:px-6">
        <m.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.6 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center"
        >
          <span className="font-mono text-sm text-accent">The real thing</span>
          <h2
            id="screens-title"
            className="text-2xl font-semibold md:text-[2.5rem] md:leading-tight"
          >
            Every screen, with a shop’s worth of data
          </h2>
          <p className="text-md text-fg-secondary">
            These are screenshots of the demo, taken from the running app in the theme you’re using
            now.
          </p>
        </m.div>

        <div
          ref={tablist}
          role="tablist"
          aria-label="Screens"
          onKeyDown={onTabKey}
          className="relative mx-auto mt-10 flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg border border-border bg-surface p-1 shadow-card"
        >
          {/* One highlight that slides to the selected tab. */}
          <span
            aria-hidden="true"
            className="absolute top-1 bottom-1 left-0 rounded-md bg-subtle shadow-card transition-[transform,width] duration-500 ease-out-expo"
            style={{ transform: `translateX(${indicator.left}px)`, width: indicator.width }}
          />
          {SCREENS.map((s, i) => (
            <button
              key={s.name}
              type="button"
              role="tab"
              id={`screen-tab-${s.name}`}
              aria-selected={i === current}
              aria-controls="screen-panel"
              tabIndex={i === current ? 0 : -1}
              onClick={() => setCurrent(i)}
              className="relative rounded-md px-3.5 py-1.5 text-base whitespace-nowrap text-fg-secondary transition-colors duration-200 hover:text-fg aria-selected:text-fg"
            >
              {s.label}
            </button>
          ))}
        </div>

        <div
          id="screen-panel"
          role="tabpanel"
          aria-labelledby={`screen-tab-${screen.name}`}
          className="mt-8"
        >
          <m.div
            initial={{ opacity: 0, y: 48, rotateX: 8 }}
            whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformPerspective: 1600 }}
          >
            <TiltFrame>
              <div className="relative aspect-[16/10]">
                {SCREENS.map((s, i) => (
                  <img
                    key={s.name}
                    src={`/screenshots/${s.name}-${theme}-1600.webp`}
                    srcSet={`/screenshots/${s.name}-${theme}-800.webp 800w, /screenshots/${s.name}-${theme}-1600.webp 1600w`}
                    sizes="(min-width: 1240px) 1192px, calc(100vw - 32px)"
                    width={1600}
                    height={1000}
                    alt={i === current ? s.alt : ''}
                    aria-hidden={i === current ? undefined : true}
                    loading="lazy"
                    decoding="async"
                    className={cn(
                      'absolute inset-0 h-full w-full object-cover object-top transition-[opacity,transform] duration-700 ease-out-expo',
                      i === current ? 'scale-100 opacity-100' : 'scale-[1.015] opacity-0',
                    )}
                  />
                ))}
              </div>
            </TiltFrame>
          </m.div>
          <p
            key={screen.name}
            className="mt-6 animate-rise-in text-center text-md text-fg-secondary"
          >
            {screen.caption}
          </p>
        </div>
      </div>
    </section>
  );
}
