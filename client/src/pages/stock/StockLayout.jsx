import { useState } from 'react';
import { PackagePlus, SlidersHorizontal } from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { Page } from '@/components/layout/Page';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { AdjustStockDialog } from '@/features/stock/AdjustStockDialog';
import { ReceiveStockDialog } from '@/features/stock/ReceiveStockDialog';
import { cn } from '@/lib/cn';

const TABS = [
  { to: '/stock', label: 'Movements', end: true },
  { to: '/stock/receipts', label: 'Receipts' },
  { to: '/stock/low', label: 'Low stock' },
];

export default function StockLayout() {
  const [receive, setReceive] = useState(null); // { products } | null
  const [adjust, setAdjust] = useState(null); // { product } | null

  const actions = {
    openReceive: (products = []) => setReceive({ products }),
    openAdjust: (product = null) => setAdjust({ product }),
  };

  return (
    <Page>
      <PageHeader
        title="Stock"
        description="Every change to stock is recorded here, with who made it and why."
        actions={
          <>
            <Button onClick={() => actions.openAdjust()}>
              <SlidersHorizontal strokeWidth={1.75} /> Adjust stock
            </Button>
            <Button variant="primary" onClick={() => actions.openReceive()}>
              <PackagePlus strokeWidth={1.75} /> Receive stock
            </Button>
          </>
        }
      >
        <nav aria-label="Stock sections" className="flex items-center gap-5 border-b border-border">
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

      <Outlet context={actions} />

      <ReceiveStockDialog
        open={receive !== null}
        onOpenChange={(open) => !open && setReceive(null)}
        products={receive?.products ?? []}
      />
      <AdjustStockDialog
        open={adjust !== null}
        onOpenChange={(open) => !open && setAdjust(null)}
        product={adjust?.product ?? null}
      />
    </Page>
  );
}
