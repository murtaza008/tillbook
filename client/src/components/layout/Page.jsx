import { cn } from '@/lib/cn';

/** Standard page container. `bleed` is for full-height screens like POS. */
export function Page({ className, bleed = false, ...props }) {
  return (
    <div
      className={cn(
        bleed ? 'h-full' : 'mx-auto w-full max-w-[1440px] px-4 py-5 md:px-6 md:py-6',
        className,
      )}
      {...props}
    />
  );
}
