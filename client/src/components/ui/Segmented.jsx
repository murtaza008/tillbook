import { ToggleGroup } from 'radix-ui';
import { cn } from '@/lib/cn';

/**
 * Compact single choice ("30 days | 12 months", "Percent | Amount", grid/list).
 * A toggle group, not tabs: it picks a value and has no panels of its own.
 *   <Segmented aria-label="Chart period" value={v} onValueChange={setV}
 *              options={[{ value: 'days', label: '30 days' }]} />
 * An option with `icon` shows only the icon; its label becomes the accessible name.
 * `content` replaces the visible label (e.g. a label with a count).
 */
export function Segmented({ value, onValueChange, options, className, ...props }) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      // Clicking the selected option would clear it; a segmented control always has one.
      onValueChange={(next) => next && onValueChange(next)}
      className={cn(
        'inline-flex h-8 items-center gap-0.5 rounded-md border border-border bg-subtle p-0.5',
        className,
      )}
      {...props}
    >
      {options.map(({ value: optionValue, label, icon: Icon, content }) => (
        <ToggleGroup.Item
          key={optionValue}
          value={optionValue}
          aria-label={Icon ? label : undefined}
          className={cn(
            'inline-flex h-full items-center rounded-sm px-2.5 text-sm font-medium text-fg-muted',
            'transition-colors duration-150 hover:text-fg',
            'data-[state=on]:bg-surface data-[state=on]:text-fg data-[state=on]:ring-1 data-[state=on]:ring-border',
          )}
        >
          {Icon ? <Icon size={16} strokeWidth={1.75} aria-hidden="true" /> : (content ?? label)}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
