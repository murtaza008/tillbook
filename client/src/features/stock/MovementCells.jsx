import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';
import { ADJUSTMENT_REASON_LABELS, MOVEMENT_TYPE_LABELS } from './constants';

const TYPE_TONES = {
  stock_in: 'accent',
  return: 'outline',
  sale: 'neutral',
  adjustment: 'warning',
  import: 'outline',
};

export function MovementType({ type }) {
  return <Badge tone={TYPE_TONES[type] ?? 'neutral'}>{MOVEMENT_TYPE_LABELS[type] ?? type}</Badge>;
}

/** Signed quantity: "+24" in accent, "−3" plain. Uses a real minus sign. */
export function QuantityChange({ quantity, className }) {
  const positive = quantity > 0;
  return (
    <span
      className={cn('font-medium tabular-nums', positive ? 'text-accent' : 'text-fg', className)}
    >
      {positive ? '+' : '−'}
      {Math.abs(quantity)}
    </span>
  );
}

/** "SI-000012 · Shenzhen Parts" or "Damaged · Cracked in box". */
export function MovementReference({ movement }) {
  const label =
    movement.type === 'adjustment'
      ? (ADJUSTMENT_REASON_LABELS[movement.reason] ?? movement.refLabel)
      : movement.refLabel;
  return (
    <span className="flex min-w-0 flex-col">
      <span className={cn('truncate', movement.type !== 'adjustment' && 'font-mono text-sm')}>
        {label || '—'}
      </span>
      {movement.note && <span className="truncate text-sm text-fg-muted">{movement.note}</span>}
    </span>
  );
}
