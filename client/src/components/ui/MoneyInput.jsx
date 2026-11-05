import { parseMoney, toMajorString } from '@tillbook/shared/money';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { useFieldProps } from './field-context';
import { inputBase } from './Input';

/**
 * Amount field. The form keeps the typed string (so "12." doesn't jump around); on blur it
 * is tidied to "12.00". Convert with parseMoney(value, digits) when submitting.
 */
export function MoneyInput({ className, value, onChange, onBlur, ...rest }) {
  const props = useFieldProps(rest);
  const { symbol, digits } = useMoney();
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-muted"
      >
        {symbol}
      </span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/[^\d.,]/g, ''))}
        onBlur={(event) => {
          const minor = parseMoney(value, digits);
          if (minor !== null) onChange(toMajorString(minor, digits));
          onBlur?.(event);
        }}
        className={cn(inputBase, 'pl-7 text-right tabular-nums', className)}
        {...props}
      />
    </div>
  );
}
