import { NAV_ITEMS } from '@/app/navigation';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Page } from './Page';

/** Scaffold for modules that are built in later phases. */
export function ModulePlaceholder({ path, description }) {
  const item = NAV_ITEMS.find((nav) => nav.to === path);
  return (
    <Page>
      <PageHeader title={item.label} description={description} />
      <div className="rounded-lg border border-dashed border-border-strong bg-surface">
        <EmptyState icon={item.icon} title={`${item.label} is not built yet`} />
      </div>
    </Page>
  );
}
