import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';

/** Stock number with a warning badge when low and a danger badge when out. */
export function StockCell({ stock, status, className }) {
  if (status === 'out') {
    return (
      <span className={cn('inline-flex items-center gap-2', className)}>
        <Badge tone="danger">Out</Badge>
        <span className="text-fg-muted tabular-nums">{stock}</span>
      </span>
    );
  }
  if (status === 'low') {
    return (
      <span className={cn('inline-flex items-center gap-2', className)}>
        <Badge tone="warning">Low</Badge>
        <span className="tabular-nums">{stock}</span>
      </span>
    );
  }
  return <span className={cn('tabular-nums', className)}>{stock}</span>;
}
