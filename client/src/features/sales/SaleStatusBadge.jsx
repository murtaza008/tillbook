import { SALE_STATUS_LABELS } from '@tillbook/shared/constants';
import { Badge } from '@/components/ui/Badge';

const TONES = { completed: 'outline', partially_returned: 'warning', returned: 'danger' };

export function SaleStatusBadge({ status }) {
  return <Badge tone={TONES[status] ?? 'neutral'}>{SALE_STATUS_LABELS[status] ?? status}</Badge>;
}
