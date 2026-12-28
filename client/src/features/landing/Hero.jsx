import { Fragment, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Menu, X } from 'lucide-react';
import { Link } from 'react-router';
import { homePathForRole } from '@/app/navigation';
import { Logo } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useDemoLogin } from '@/features/auth/api';
import { cn } from '@/lib/cn';
import { sessionQuery } from '@/lib/session';

export function DemoButtons({ className }) {
  const demo = useDemoLogin();
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="primary"
          size="lg"
          loading={demo.isPending && demo.variables === 'admin'}
          disabled={demo.isPending}
          onClick={() => demo.mutate('admin')}
          className="group h-12 px-6 text-md"
        >
          Try as Admin
          <ArrowRight
            strokeWidth={2}
            className="transition-transform duration-300 ease-out-expo group-hover:translate-x-1"
          />
        </Button>
        <Button
          size="lg"
          loading={demo.isPending && demo.variables === 'staff'}
          disabled={demo.isPending}
          onClick={() => demo.mutate('staff')}
          className="h-12 px-6 text-md"
        >
          Try as Staff
        </Button>
      </div>
      {demo.isError && <Alert className="max-w-md">{demo.error.message}</Alert>}
    </div>
  );
}

const LINKS = [
  ['#story', 'How it works'],
  ['#screens', 'Screens'],
  ['#features', 'Features'],
  ['#tech', 'Under the hood'],
];

export function LandingHeader() {
  const session = useQuery(sessionQuery);
  const user = session.data;
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-40 border-b transition-[background-color,border-color] duration-300',
        scrolled || menuOpen ? 'border-border bg-bg' : 'border-transparent bg-transparent',
      )}
    >
      <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-6 px-4 md:px-6">
        <Link to="/" aria-label="Tillbook home" className="rounded-md">
          <Logo />
        </Link>
        <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
          {LINKS.map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="rounded-md px-3 py-1.5 text-base text-fg-secondary transition-colors duration-200 hover:bg-hover hover:text-fg"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <Button variant="primary" asChild>
              <Link to={homePathForRole(user.role)}>
                Open Tillbook
                <ArrowRight strokeWidth={1.75} className="max-sm:hidden" />
              </Link>
            </Button>
          ) : (
            <>
              <Button variant="ghost" asChild className="hidden sm:inline-flex">
                <Link to="/login">Sign in</Link>
              </Button>
              <Button variant="primary" asChild>
                <a href="#demo">Try the demo</a>
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X strokeWidth={1.75} /> : <Menu strokeWidth={1.75} />}
          </Button>
        </div>
      </div>
      {menuOpen && (
        <nav
          aria-label="Sections"
          className="animate-rise-in border-t border-border px-4 py-2 md:hidden"
        >
          {LINKS.map(([href, label]) => (
            <a
              key={href}
              href={href}
              onClick={() => setMenuOpen(false)}
              className="block rounded-md px-2 py-2.5 text-md text-fg-secondary hover:bg-hover hover:text-fg"
            >
              {label}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}

const HEADLINE = ['Run', 'the', 'till.', 'Trust', 'the', 'stock.', 'Know', 'the', 'profit.'];

/** The first screen's text. Words rise in one after another; the text is there from the start. */
export function Hero() {
  return (
    <div className="flex max-w-[34rem] flex-col gap-6 pt-6 lg:pt-0">
      <span className="flex w-fit animate-rise-in items-center gap-2 rounded-full border border-border bg-surface py-1 pr-3 pl-1.5 text-sm text-fg-secondary shadow-card">
        <span className="rounded-full bg-accent-tint px-2 py-0.5 text-xs font-medium text-accent">
          Live demo
        </span>
        Point of sale and inventory, no sign-up
      </span>
      <h1 className="text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.025em] md:text-[3.5rem]">
        {HEADLINE.map((word, i) => (
          // The space sits outside the clipped box, where the browser keeps it.
          <Fragment key={`${word}-${i}`}>
            <span className="inline-block overflow-hidden pb-1 align-bottom">
              <span
                className={cn(
                  'inline-block animate-[word-in_900ms_var(--ease-out-expo)_both]',
                  i >= 6 && 'text-accent',
                )}
                style={{ animationDelay: `${80 + i * 55}ms` }}
              >
                {word}
              </span>
            </span>
            {i < HEADLINE.length - 1 && ' '}
          </Fragment>
        ))}
      </h1>
      <p
        className="animate-rise-in text-lg leading-relaxed text-fg-secondary"
        style={{ animationDelay: '450ms' }}
      >
        Tillbook is a point of sale and stock system for small shops. Scan to sell, print the
        receipt, take returns, and see what you really earn, with every unit tracked in a ledger.
      </p>
      <div
        id="demo"
        className="flex animate-rise-in scroll-mt-24 flex-col gap-3"
        style={{ animationDelay: '600ms' }}
      >
        <DemoButtons />
        <p className="max-w-md text-base text-fg-muted">
          Admin sees everything. Staff can sell and take returns but never sees cost or profit. The
          demo shop resets every day.
        </p>
      </div>
    </div>
  );
}
