import { Link } from 'react-router';
import { Logo } from '@/components/brand/Logo';
import { Button } from '@/components/ui/Button';
import { PageTitle } from '@/components/ui/PageTitle';

/** A voided receipt: the page that was asked for isn't on the books. */
function VoidReceipt() {
  return (
    <div
      aria-hidden="true"
      className="relative w-60 rotate-[-2deg] animate-rise-in rounded-sm border border-border bg-surface px-5 py-6 font-mono text-[12px] leading-5 text-fg-secondary shadow-lift"
    >
      <p className="text-center font-medium text-fg">TILLBOOK</p>
      <div className="my-3 border-t border-dashed border-border-strong" />
      <div className="flex justify-between">
        <span>Page</span>
        <span>404</span>
      </div>
      <div className="flex justify-between">
        <span>Found</span>
        <span>0</span>
      </div>
      <div className="my-3 border-t border-dashed border-border-strong" />
      <div className="flex justify-between font-medium text-fg">
        <span>TOTAL</span>
        <span>0.00</span>
      </div>
      <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 animate-[pop-in_400ms_var(--ease-out-expo)_500ms_both] rounded-md border-2 border-danger px-3 py-0.5 font-sans text-lg font-semibold tracking-[0.2em] text-danger">
        VOID
      </span>
    </div>
  );
}

export default function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-bg px-6 py-8">
      <Link to="/" aria-label="Tillbook home" className="w-fit rounded-md">
        <Logo />
      </Link>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col-reverse items-center justify-center gap-10 md:flex-row md:justify-between">
        <div className="flex max-w-sm animate-rise-in flex-col items-start gap-3">
          <p className="font-mono text-sm text-fg-muted">404</p>
          <PageTitle>Page not found</PageTitle>
          <h1 className="text-xl font-semibold">This page does not exist</h1>
          <p className="text-fg-secondary">
            The link may be old or mistyped. Go back to the start and use search to find what you
            need.
          </p>
          <Button variant="primary" asChild className="mt-2">
            <Link to="/">Go to Tillbook</Link>
          </Button>
        </div>
        <VoidReceipt />
      </div>
    </div>
  );
}
