import { Skeleton, SkeletonText } from '@/components/ui/Skeleton';
import { Page } from './Page';

/** Generic page-shaped skeleton shown while a lazy route chunk loads. */
export function PageSkeleton() {
  return (
    <Page aria-busy="true" aria-label="Loading page">
      <div className="flex flex-col gap-2 pb-5">
        <Skeleton className="h-7 w-48" />
        <SkeletonText className="w-72" />
      </div>
      <div className="rounded-lg border border-border bg-surface">
        <div className="h-9 border-b border-border bg-subtle" />
        {Array.from({ length: 8 }, (_, i) => (
          <div
            key={i}
            className="flex h-10 items-center gap-6 border-b border-border px-4 last:border-b-0"
          >
            <SkeletonText className="w-40" />
            <SkeletonText className="w-24" />
            <SkeletonText className="ml-auto w-16" />
          </div>
        ))}
      </div>
    </Page>
  );
}
