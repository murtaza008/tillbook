import { Store } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';

// Shop name, logo, currency, tax and receipt footer arrive in phase 10.
export default function ShopSettings() {
  return (
    <div className="rounded-lg border border-dashed border-border-strong bg-surface">
      <EmptyState icon={Store} title="Shop settings are not built yet" />
    </div>
  );
}
