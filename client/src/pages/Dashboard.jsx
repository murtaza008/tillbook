import { lazy, Suspense, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LayoutDashboard } from 'lucide-react';
import { Link } from 'react-router';
import { Page } from '@/components/layout/Page';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Segmented } from '@/components/ui/Segmented';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import {
  KpiTile,
  LowStockCard,
  PaymentSplit,
  RankedProducts,
  RecentSales,
} from '@/features/dashboard/DashboardParts';
import { browserTimeZone, dashboardQuery } from '@/features/reports/api';
import { ChartLegend } from '@/features/reports/ChartLegend';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { parseDay, weekdayName } from '@/lib/dates';
import { useRealtimeState } from '@/lib/realtime';

// Recharts is only downloaded when a chart is on screen.
const SalesChart = lazy(() => import('@/features/reports/SalesChart'));

const todayFmt = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});

function LiveIndicator() {
  const { status } = useRealtimeState();
  const live = status === 'live';
  return (
    <span
      className="inline-flex items-center gap-1.5 text-sm text-fg-secondary"
      role="status"
      title={live ? 'New sales and returns appear here as they happen' : undefined}
    >
      <span
        aria-hidden="true"
        className={cn('size-2 rounded-full', live ? 'bg-accent' : 'bg-fg-faint')}
      />
      {live ? 'Live' : status === 'connecting' ? 'Connecting…' : 'Offline'}
    </span>
  );
}

function ChartSkeleton() {
  return <Skeleton className="h-[260px] w-full rounded-md" />;
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <Skeleton className="h-[106px] rounded-lg" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-[340px] rounded-lg lg:col-span-2" />
        <Skeleton className="h-[340px] rounded-lg" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-80 rounded-lg" />
        <Skeleton className="h-80 rounded-lg" />
        <Skeleton className="h-80 rounded-lg" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const tz = browserTimeZone();
  const { format } = useMoney();
  const dashboard = useQuery(dashboardQuery(tz));
  const { lastSale } = useRealtimeState();
  const [chartRange, setChartRange] = useState('days');
  const data = dashboard.data;
  const weekday = data ? weekdayName(data.comparedWith) : '';
  const count = (n) => n.toLocaleString('en-US');

  return (
    <Page>
      <PageHeader
        title="Dashboard"
        description={data ? todayFmt.format(parseDay(data.today)) : ' '}
        actions={<LiveIndicator />}
      />

      {dashboard.isError && !data ? (
        <Alert title="The dashboard couldn’t be loaded">
          {dashboard.error.message}{' '}
          <Button variant="link" onClick={() => dashboard.refetch()}>
            Try again
          </Button>
        </Alert>
      ) : !data ? (
        <DashboardSkeleton />
      ) : (
        <div className="flex flex-col gap-4">
          <section aria-label="Today">
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-4">
              <KpiTile
                label="Today’s sales"
                value={data.kpis.netSales.value}
                previous={data.kpis.netSales.previous}
                format={format}
                weekday={weekday}
              />
              <KpiTile
                label="Today’s profit"
                value={data.kpis.profit.value}
                previous={data.kpis.profit.previous}
                format={format}
                weekday={weekday}
              />
              <KpiTile
                label="Number of sales"
                value={data.kpis.sales.value}
                previous={data.kpis.sales.previous}
                format={count}
                weekday={weekday}
              />
              <KpiTile
                label="Average sale"
                value={data.kpis.averageSale.value}
                previous={data.kpis.averageSale.previous}
                format={format}
                weekday={weekday}
              />
            </dl>
            <p className="mt-1.5 text-xs text-fg-muted">
              Compared with last {weekday} up to the same time of day. Sales are after discounts and
              returns, without tax.
            </p>
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Sales and profit"
                description={chartRange === 'days' ? 'Last 30 days' : 'Last 12 months'}
                actions={
                  <Segmented
                    aria-label="Chart period"
                    value={chartRange}
                    onValueChange={setChartRange}
                    options={[
                      { value: 'days', label: '30 days' },
                      { value: 'months', label: '12 months' },
                    ]}
                  />
                }
              />
              <div className="flex flex-col gap-3 p-4">
                <ChartLegend />
                <Suspense fallback={<ChartSkeleton />}>
                  <SalesChart data={data.chart[chartRange]} />
                </Suspense>
              </div>
            </Card>
            <PaymentSplit payments={data.payments} />
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-3">
            <Card>
              <Tabs defaultValue="quantity">
                <CardHeader title="Top products" description="Last 30 days, after returns" />
                <TabsList className="px-4">
                  <TabsTrigger value="quantity">By quantity</TabsTrigger>
                  <TabsTrigger value="profit">By profit</TabsTrigger>
                </TabsList>
                <TabsContent value="quantity" className="py-2">
                  <RankedProducts
                    items={data.topProducts.byQuantity}
                    metric="quantity"
                    emptyText="No sales in the last 30 days."
                  />
                </TabsContent>
                <TabsContent value="profit" className="py-2">
                  <RankedProducts
                    items={data.topProducts.byProfit}
                    metric="profit"
                    emptyText="No profitable sales in the last 30 days."
                  />
                </TabsContent>
              </Tabs>
            </Card>
            <LowStockCard lowStock={data.lowStock} />
            <RecentSales sales={data.recentSales} highlightId={lastSale?.id} />
          </div>

          {data.recentSales.length === 0 && (
            <EmptyState
              icon={LayoutDashboard}
              title="Nothing sold yet"
              description="Make a sale at the till and this page fills in, live."
              action={
                <Button variant="primary" asChild>
                  <Link to="/pos">Open POS</Link>
                </Button>
              }
            />
          )}
        </div>
      )}
    </Page>
  );
}
