import { cn } from '@/lib/cn';
import { useFieldProps } from './field-context';

export const inputBase = [
  'h-8 w-full min-w-0 rounded-md border border-border-strong bg-surface px-2.5 text-base text-fg',
  'placeholder:text-fg-faint',
  'transition-[border-color,box-shadow] duration-150 ease-out',
  'hover:border-fg-faint',
  'focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20 focus-visible:outline-none',
  'disabled:cursor-not-allowed disabled:bg-subtle disabled:text-fg-muted',
  'aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/20',
];

export function Input({ className, ...props }) {
  return <input className={cn(inputBase, className)} {...useFieldProps(props)} />;
}

/** Input with leading/trailing adornments (icon, currency symbol, unit). */
export function InputGroup({ className, leading, trailing, inputClassName, ...props }) {
  const fieldProps = useFieldProps(props);
  return (
    <div className={cn('relative flex items-center', className)}>
      {leading && (
        <span className="pointer-events-none absolute left-2.5 flex items-center text-fg-muted [&_svg]:size-4">
          {leading}
        </span>
      )}
      <input
        className={cn(inputBase, leading && 'pl-8', trailing && 'pr-8', inputClassName)}
        {...fieldProps}
      />
      {trailing && (
        <span className="absolute right-2 flex items-center text-fg-muted [&_svg]:size-4">
          {trailing}
        </span>
      )}
    </div>
  );
}

export function Textarea({ className, ...props }) {
  return (
    <textarea
      className={cn(inputBase, 'h-auto min-h-20 resize-y py-1.5 leading-normal', className)}
      {...useFieldProps(props)}
    />
  );
}
