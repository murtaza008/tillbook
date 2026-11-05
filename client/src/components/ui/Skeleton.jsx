import { cn } from '@/lib/cn';

export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-shimmer rounded-sm bg-subtle', className)}
      {...props}
    />
  );
}

/** Text-height skeleton line; width as a Tailwind class (w-24, w-1/2…). */
export function SkeletonText({ className }) {
  return <Skeleton className={cn('my-[3px] h-3.5 w-24', className)} />;
}
