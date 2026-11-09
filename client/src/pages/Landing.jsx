import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { homePathForRole } from '@/app/navigation';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useDemoLogin } from '@/features/auth/api';
import { cn } from '@/lib/cn';
import { sessionQuery } from '@/lib/session';

const FEATURES = [
  {
    image: 'pos',
    title: 'Checkout that keeps up with the queue',
    text: 'Scan a barcode and it’s in the cart. Discounts, cash and change, an optional customer, then an 80mm receipt or an A4 invoice. The cart survives a refresh, so a sale is never lost.',
    alt: 'The point-of-sale screen: a product grid with category filters and a cart with four items and a Charge button',
  },
  {
    image: 'inventory',
    title: 'Stock counts you can trust',
    text: 'Every unit in or out is a ledger entry: sales, returns, deliveries and adjustments. Moving off a spreadsheet? Import it with a preview that flags duplicates and bad rows before anything is saved.',
    alt: 'The product list with SKUs, prices, margins and low-stock warnings',
  },
  {
    image: 'returns',
    title: 'Returns that add up',
    text: 'A return starts from the original invoice and can never exceed what was sold. The items go back into stock and the refund matches what the customer paid, discounts and all.',
    alt: 'An invoice with a return dialog open, choosing how many of each item come back',
  },
  {
    image: 'reports',
    title: 'Profit, not just takings',
    text: 'Profit uses the cost at the time of each sale, after discounts and returns, so changing a price never rewrites the past. Export any period to Excel for your accountant.',
    alt: 'The sales report: net sales, profit and margin by day with a chart and totals',
  },
];

/** A real screenshot of the app in a plain frame. Sized up front so nothing shifts. */
function Screenshot({
  name,
  alt,
  priority = false,
  sizes = '(min-width: 1152px) 1120px, calc(100vw - 32px)',
  className,
}) {
  return (
    <figure
      className={cn('overflow-hidden rounded-lg border border-border-strong bg-surface', className)}
    >
      <img
        src={`/screenshots/${name}-1600.webp`}
        srcSet={`/screenshots/${name}-800.webp 800w, /screenshots/${name}-1600.webp 1600w`}
        sizes={sizes}
        width={1600}
        height={1000}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding={priority ? 'sync' : 'async'}
        className="block h-auto w-full"
      />
    </figure>
  );
}

function DemoButtons({ size = 'lg' }) {
  const demo = useDemoLogin();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <Button
          variant="primary"
          size={size}
          loading={demo.isPending && demo.variables === 'admin'}
          disabled={demo.isPending}
          onClick={() => demo.mutate('admin')}
          className="h-11 px-5 text-md"
        >
          Try as Admin
        </Button>
        <Button
          size={size}
          loading={demo.isPending && demo.variables === 'staff'}
          disabled={demo.isPending}
          onClick={() => demo.mutate('staff')}
          className="h-11 px-5 text-md"
        >
          Try as Staff
        </Button>
      </div>
      {demo.isError && <Alert className="max-w-md">{demo.error.message}</Alert>}
    </div>
  );
}

export default function LandingPage() {
  const session = useQuery(sessionQuery);
  const user = session.data;

  return (
    <div className="min-h-dvh bg-bg text-md text-fg">
      <title>Tillbook: inventory and checkout for small shops</title>
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between gap-4 px-4">
          <span className="text-lg font-semibold tracking-tight">Tillbook</span>
          <nav aria-label="Main" className="flex items-center gap-2">
            {user ? (
              <Button variant="primary" asChild>
                <Link to={homePathForRole(user.role)}>
                  Open Tillbook
                  <ArrowRight strokeWidth={1.75} />
                </Link>
              </Button>
            ) : (
              <>
                <Button variant="ghost" asChild>
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button variant="primary" asChild>
                  <a href="#demo">Try the demo</a>
                </Button>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        <section
          className="mx-auto max-w-[1120px] px-4 pt-14 pb-16 md:pt-20"
          aria-labelledby="hero-title"
        >
          <div className="flex max-w-[640px] flex-col gap-5">
            <h1 id="hero-title" className="text-2xl leading-tight font-semibold md:text-[2.5rem]">
              Inventory and checkout for small shops, in one place
            </h1>
            <p className="text-lg leading-relaxed text-fg-secondary">
              Tillbook replaces the stock spreadsheet: scan to sell, print receipts, take returns,
              and see what you actually earn, with stock counts that stay right.
            </p>
            <div id="demo" className="flex scroll-mt-24 flex-col gap-2 pt-1">
              <DemoButtons />
              <p className="text-base text-fg-muted">
                No sign-up. Admin sees everything; Staff can sell and take returns but never sees
                cost or profit. Demo data resets every day.
              </p>
            </div>
          </div>
          <Screenshot
            name="dashboard"
            priority
            alt="The Tillbook dashboard: today’s sales and profit compared with last week, a 30-day sales and profit chart, payment methods, top products and low stock"
            className="mt-12"
          />
        </section>

        <div className="border-t border-border bg-surface">
          {FEATURES.map((feature, index) => (
            <section
              key={feature.image}
              aria-labelledby={`feature-${feature.image}`}
              className={cn(
                'mx-auto grid max-w-[1120px] items-center gap-8 border-b border-border px-4 py-16 last:border-b-0 md:gap-12 md:py-20',
                // The screenshot always gets the wide column, whichever side it's on.
                index % 2 === 1
                  ? 'md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]'
                  : 'md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]',
              )}
            >
              <div className={cn('flex flex-col gap-3', index % 2 === 1 && 'md:order-2')}>
                <h2 id={`feature-${feature.image}`} className="text-xl font-semibold">
                  {feature.title}
                </h2>
                <p className="leading-relaxed text-fg-secondary">{feature.text}</p>
              </div>
              <Screenshot
                name={feature.image}
                alt={feature.alt}
                sizes="(min-width: 768px) 640px, calc(100vw - 32px)"
              />
            </section>
          ))}
        </div>

        <section
          className="mx-auto flex max-w-[1120px] flex-col items-start gap-5 px-4 py-16"
          aria-labelledby="cta-title"
        >
          <h2 id="cta-title" className="text-xl font-semibold">
            Look around with a demo account
          </h2>
          <DemoButtons />
          <p className="text-base text-fg-muted">
            Built with React, Node.js, Express, MongoDB and Socket.IO.
          </p>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto max-w-[1120px] px-4 py-6 text-base text-fg-muted">
          A portfolio project.
        </div>
      </footer>
    </div>
  );
}
