import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { m, useMotionValueEvent, useReducedMotion, useScroll } from 'motion/react';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/theme';
import { scrollToTarget } from './smoothScroll';

const SceneCanvas = lazy(() => import('./SceneCanvas'));

const STORY = [
  {
    id: 'scan',
    step: '01',
    label: 'Scan',
    title: 'Scan it and it’s in the cart',
    text: 'Barcode scanners type like a keyboard, so the till listens for them wherever the cursor is. Search by name, SKU or brand finds the rest in a few milliseconds, even with hundreds of products.',
    points: [
      'F2 search, Enter add, + and − for quantity',
      'Live stock on every product card',
      'Out-of-stock items can’t be sold',
    ],
  },
  {
    id: 'pay',
    step: '02',
    label: 'Pay',
    title: 'Take the money, print the receipt',
    text: 'Cash with quick amounts and change due, card or bank transfer. The receipt is sized for 80 mm thermal printers, and an A4 PDF invoice is one click away.',
    points: [
      'A retried checkout never charges twice',
      'Line and whole-cart discounts',
      'Add a customer in two fields',
    ],
  },
  {
    id: 'stock',
    step: '03',
    label: 'Stock',
    title: 'Stock that counts itself',
    text: 'Every unit in or out is a ledger entry: sales, returns, deliveries and damage. The count can always be rebuilt from the ledger, and anything at its reorder level is flagged before it runs out.',
    points: [
      'Receive deliveries by scanning',
      'Import a spreadsheet with a preview first',
      'Low stock in the sidebar and the bell',
    ],
  },
  {
    id: 'profit',
    step: '04',
    label: 'Profit',
    title: 'Profit you can believe',
    text: 'Each sale keeps what the items cost that day, so a new supplier price never rewrites last month. Discounts and returns come off before profit, and any period exports to Excel.',
    points: [
      'Today against the same weekday last week',
      'Sales by day or month, products by margin',
      'Staff never see cost or profit',
    ],
  },
];

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** If WebGL fails for any reason, show the still instead of breaking the page. */
class SceneBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Still() {
  const { theme } = useTheme();
  return (
    <img
      src={`/screenshots/pos-${theme}-800.webp`}
      alt=""
      width={800}
      height={500}
      className="m-auto w-full max-w-xl rounded-lg border border-border shadow-lift"
    />
  );
}

const reveal = {
  hidden: { opacity: 0, y: 28 },
  shown: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] },
  }),
};

function StoryStep({ item }) {
  return (
    <m.div
      initial="hidden"
      whileInView="shown"
      viewport={{ amount: 0.5, once: false }}
      className="flex max-w-[30rem] flex-col gap-4"
    >
      <m.span
        variants={reveal}
        custom={0}
        className="flex items-center gap-3 font-mono text-sm text-accent"
      >
        <span>{item.step}</span>
        <span className="h-px w-10 bg-accent/40" aria-hidden="true" />
        <span className="font-sans font-medium">{item.label}</span>
      </m.span>
      <m.h2
        variants={reveal}
        custom={1}
        className="text-2xl leading-tight font-semibold md:text-[2.25rem] md:leading-[1.15]"
      >
        {item.title}
      </m.h2>
      <m.p variants={reveal} custom={2} className="text-md leading-relaxed text-fg-secondary">
        {item.text}
      </m.p>
      <m.ul variants={reveal} custom={3} className="mt-1 flex flex-col gap-2.5">
        {item.points.map((point) => (
          <li key={point} className="flex items-start gap-2.5 text-base text-fg-secondary">
            <span className="mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full bg-accent-tint text-accent">
              <Check size={12} strokeWidth={2.5} aria-hidden="true" />
            </span>
            {point}
          </li>
        ))}
      </m.ul>
    </m.div>
  );
}

/**
 * Hero plus the four-step story. The 3D scene stays pinned while the text scrolls past;
 * scroll position drives the scene (0 = hero … 1 = profit).
 */
export function StoryStage({ hero }) {
  const section = useRef(null);
  const progress = useRef(0);
  const reduced = useReducedMotion() ?? false;
  const [step, setStep] = useState(0);
  const [load, setLoad] = useState(false);
  const [active, setActive] = useState(true);
  const [webgl] = useState(hasWebGL);
  const [eventSource, setEventSource] = useState(null);

  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end end'] });
  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    progress.current = value;
    setStep(Math.round(value * STORY.length));
  });

  // The headline paints first; three.js loads once the browser is idle.
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 300));
    const cancel = window.cancelIdleCallback ?? clearTimeout;
    const handle = idle(() => setLoad(true), { timeout: 1200 });
    return () => cancel(handle);
  }, []);

  // Stop rendering when the story is off screen.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting));
    observer.observe(section.current);
    return () => observer.disconnect();
  }, []);

  const jumpTo = (index) => {
    const el = section.current;
    const top = el.offsetTop + (index / STORY.length) * (el.offsetHeight - window.innerHeight);
    scrollToTarget(top, { immediate: reduced });
  };

  return (
    <section
      ref={(el) => {
        section.current = el;
        if (el && el !== eventSource) setEventSource(el);
      }}
      id="story"
      aria-label="How Tillbook works"
      className="relative"
    >
      {/* The scene spans the whole section and stays pinned while the text scrolls over it:
          a band at the top on phones, the full screen on desktop (pictured on the right). */}
      <div className="pointer-events-none absolute inset-0">
        <div className="sticky top-14 h-[38svh] lg:top-0 lg:h-dvh">
          <div
            className={cn(
              'absolute inset-0 transition-opacity duration-1000 ease-out',
              load ? 'opacity-100' : 'opacity-0',
            )}
          >
            {load &&
              (webgl ? (
                <SceneBoundary fallback={<Still />}>
                  <Suspense fallback={null}>
                    <SceneCanvas
                      progress={progress}
                      reduced={reduced}
                      active={active}
                      eventSource={eventSource}
                    />
                  </Suspense>
                </SceneBoundary>
              ) : (
                <div className="grid h-full place-items-center px-4 lg:pl-[45%]">
                  <Still />
                </div>
              ))}
          </div>

          <div className="relative mx-auto h-full max-w-[1240px] px-4 md:px-6">
            <nav
              aria-label="Story steps"
              className="pointer-events-auto absolute right-4 bottom-10 hidden flex-col gap-2 md:right-6 lg:flex"
            >
              {['Start', ...STORY.map((s) => s.label)].map((label, index) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => jumpTo(index)}
                  aria-current={step === index ? 'step' : undefined}
                  className="group flex items-center justify-end gap-2.5 text-sm text-fg-muted transition-colors duration-200 hover:text-fg aria-[current=step]:text-fg"
                >
                  <span className="opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-aria-[current=step]:opacity-100">
                    {label}
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-border-strong transition-all duration-300 ease-out-expo group-aria-[current=step]:h-5 group-aria-[current=step]:bg-accent"
                  />
                </button>
              ))}
            </nav>
          </div>
        </div>
      </div>

      <div className="relative mx-auto max-w-[1240px] px-4 md:px-6">
        <div className="lg:max-w-[42%]">
          {/* On phones the headline starts below the scene, so it never covers it. */}
          <div className="flex min-h-[calc(100svh-3.5rem)] items-end pb-10 max-lg:pt-[38svh] lg:min-h-dvh lg:items-center lg:pb-0">
            <div className="w-full max-lg:-mx-4 max-lg:w-[calc(100%+2rem)] max-lg:bg-bg max-lg:px-4 max-lg:pt-6">
              {hero}
            </div>
          </div>
          {STORY.map((item) => (
            <div
              key={item.id}
              id={item.id}
              className="flex min-h-svh items-end pb-14 lg:min-h-dvh lg:items-center lg:pb-0"
            >
              <div className="w-full max-lg:-mx-4 max-lg:w-[calc(100%+2rem)] max-lg:bg-bg max-lg:px-4 max-lg:pt-6">
                <StoryStep item={item} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
