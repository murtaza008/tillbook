import { NavLink, Outlet } from 'react-router';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/ui/PageHeader';
import { cn } from '@/lib/cn';

const TABS = [
  { to: '/settings', label: 'Shop', end: true },
  { to: '/settings/users', label: 'Users' },
];

export default function SettingsLayout() {
  return (
    <Page>
      <PageHeader title="Settings" description="Shop details, receipts and who can sign in.">
        <nav
          aria-label="Settings sections"
          className="flex items-center gap-5 border-b border-border"
        >
          {TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={cn(
                '-mb-px inline-flex h-9 items-center border-b-2 border-transparent text-base font-medium text-fg-muted',
                'transition-colors duration-150 hover:text-fg',
                'aria-[current=page]:border-accent aria-[current=page]:text-fg',
              )}
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
      </PageHeader>
      <Outlet />
    </Page>
  );
}
