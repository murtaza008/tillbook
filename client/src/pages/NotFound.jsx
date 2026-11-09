import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { PageTitle } from '@/components/ui/PageTitle';

export default function NotFoundPage() {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-6">
      <div className="flex max-w-sm flex-col items-start gap-3">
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
    </div>
  );
}
