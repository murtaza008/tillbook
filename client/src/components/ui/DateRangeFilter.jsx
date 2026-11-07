import { RANGE_PRESETS } from '@/lib/dates';
import { cn } from '@/lib/cn';
import { inputBase } from './Input';
import { Select } from './Select';

/**
 * Preset date ranges ("Today", "Last 7 days"…) with custom from/to days.
 * value: { range, from, to } as kept in the URL; onChange gets a patch of the same keys.
 * `defaultRange` is what an empty `range` means (and is kept out of the URL).
 * `allowAll` offers "All time"; reports need a bounded period and turn it off.
 */
export function DateRangeFilter({
  value,
  onChange,
  className,
  defaultRange = 'all',
  allowAll = true,
}) {
  const range = value.range || defaultRange;
  const options = allowAll ? RANGE_PRESETS : RANGE_PRESETS.filter((p) => p.value !== 'all');
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      <Select
        aria-label="Date range"
        className="w-40"
        value={range}
        onValueChange={(next) =>
          onChange(
            next === 'custom'
              ? { range: next }
              : { range: next === defaultRange ? '' : next, from: '', to: '' },
          )
        }
        options={options}
      />
      {range === 'custom' && (
        <>
          <input
            type="date"
            aria-label="From date"
            value={value.from}
            max={value.to || undefined}
            onChange={(e) => onChange({ from: e.target.value })}
            className={cn(inputBase, 'w-36 tabular-nums')}
          />
          <span className="text-fg-muted" aria-hidden="true">
            –
          </span>
          <input
            type="date"
            aria-label="To date"
            value={value.to}
            min={value.from || undefined}
            onChange={(e) => onChange({ to: e.target.value })}
            className={cn(inputBase, 'w-36 tabular-nums')}
          />
        </>
      )}
    </div>
  );
}
