import { lazy, Suspense, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ChartColumn,
  CircleDollarSign,
  LayoutDashboard,
  ReceiptText,
  ScanBarcode,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router';
import { Page } from '@/components/layout/Page';
import { Alert } from '@/components/ui/Alert';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Segmented } from '@/components/ui/Segmented';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import {
  BusiestDays,
  CategoryCard,
  KpiCard,
  LowStockCard,
  PaceCard,
  PaymentSplit,
  RankedProducts,
  RecentSales,
} from '@/features/dashboard/DashboardParts';
import { browserTimeZone, dashboardQuery } from '@/features/reports/api';
import { ChartLegend } from '@/features/reports/ChartLegend';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useMoney } from '@/hooks/useMoney';
import { parseDay, weekdayName } from '@/lib/dates';
import { formatPercent } from '@/lib/format';
import { useRealtimeState } from '@/lib/realtime';

// Recharts is only downloaded when a chart is on screen.
const SalesChart = lazy(() => import('@/features/reports/SalesChart'));

const todayFmt = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});

function greeting(name) {
  const hour = new Date().getHours();
  const part = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  return name ? `${part}, ${name.split(' ')[0]}` : part;
}

/** Sections rise into place one after another on first load. */
function Reveal({ index, className, children }) {
  return (
    <div
      className={`animate-rise-in ${className ?? ''}`}
      style={{ animationDelay: `${index * 70}ms` }}
    >
      {children}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[164px] rounded-lg" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-[380px] rounded-lg lg:col-span-2" />
        <Skeleton className="h-[380px] rounded-lg" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-80 rounded-lg" />
        <Skeleton className="h-80 rounded-lg" />
        <Skeleton className="h-80 rounded-lg" />
      </div>
    </div>
  );
}

/** Totals over the chart's period, shown above it. */
function ChartTotals({ rows }) {
  const { format } = useMoney();
  const net = rows.reduce((sum, r) => sum + r.netSales, 0);
  const profit = rows.reduce((sum, r) => sum + r.profit, 0);
  const sales = rows.reduce((sum, r) => sum + r.sales, 0);
  const items = [
    ['Net sales', <AnimatedNumber key="n" value={net} format={format} />],
    ['Profit', <AnimatedNumber key="p" value={profit} format={format} />],
    ['Margin', formatPercent(net ? (profit / net) * 100 : 0)],
    ['Sales', <AnimatedNumber key="s" value={sales} format={(n) => n.toLocaleString('en-US')} />],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:flex sm:flex-wrap">
      {items.map(([label, value]) => (
        <div key={label} className="flex flex-col">
          <dt className="text-xs text-fg-muted">{label}</dt>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function DashboardPage() {
  const tz = browserTimeZone();
  const user = useCurrentUser();
  const { format } = useMoney();
  const dashboard = useQuery(dashboardQuery(tz));
  const { lastSale } = useRealtimeState();
  const [chartRange, setChartRange] = useState('days');
  const data = dashboard.data;
  const weekday = data ? weekdayName(data.comparedWith) : '';
  const count = (n) => n.toLocaleString('en-US');

  // The last 14 days for each card's trend line.
  const recent = data ? data.chart.days.slice(-14) : [];
  const trend = {
    netSales: recent.map((d) => d.netSales),
    profit: recent.map((d) => d.profit),
    sales: recent.map((d) => d.sales),
    average: recent.map((d) => (d.sales ? d.netSales / d.sales : 0)),
  };
  const t = data?.breakdown.today;
  const w = data?.breakdown.lastWeek;
  const lastWeekLabel = `Same time last ${weekday}`;

  return (
    <Page>
      <PageHeader
        title="Dashboard"
        description={
          data ? `${greeting(user?.name)}. ${todayFmt.format(parseDay(data.today))}.` : ' '
        }
        actions={
          <>
            <Button asChild>
              <Link to="/reports">
                <ChartColumn strokeWidth={1.75} />
                Reports
              </Link>
            </Button>
            <Button variant="primary" asChild>
              <Link to="/pos">
                <ScanBarcode strokeWidth={1.75} />
                New sale
              </Link>
            </Button>
          </>
        }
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
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                index={0}
                label="Today’s sales"
                icon={CircleDollarSign}
                value={data.kpis.netSales.value}
                previous={data.kpis.netSales.previous}
                format={format}
                weekday={weekday}
                trend={trend.netSales}
                details={[
                  ['Gross sales', format(t.gross)],
                  ['Discounts', format(-t.discounts || 0)],
                  [`Returns (${t.returnCount})`, format(-t.returns || 0)],
                  ['Net sales', format(data.kpis.netSales.value)],
                  [lastWeekLabel, format(data.kpis.netSales.previous)],
                ]}
              />
              <KpiCard
                index={1}
                label="Today’s profit"
                icon={TrendingUp}
                value={data.kpis.profit.value}
                previous={data.kpis.profit.previous}
                format={format}
                weekday={weekday}
                trend={trend.profit}
                details={[
                  ['Net sales', format(data.kpis.netSales.value)],
                  ['Cost of goods', format(-t.cost || 0)],
                  ['Profit', format(data.kpis.profit.value)],
                  ['Margin', formatPercent(t.margin)],
                  [
                    `${lastWeekLabel}`,
                    `${format(data.kpis.profit.previous)} · ${formatPercent(w.margin)}`,
                  ],
                ]}
              />
              <KpiCard
                index={2}
                label="Number of sales"
                icon={ReceiptText}
                value={data.kpis.sales.value}
                previous={data.kpis.sales.previous}
                format={count}
                weekday={weekday}
                trend={trend.sales}
                details={[
                  ['Sales', count(data.kpis.sales.value)],
                  ['Items sold, after returns', count(t.items)],
                  [
                    'Items per sale',
                    data.kpis.sales.value ? (t.items / data.kpis.sales.value).toFixed(1) : '0',
                  ],
                  ['Returns', count(t.returnCount)],
                  [lastWeekLabel, count(data.kpis.sales.previous)],
                ]}
              />
              <KpiCard
                index={3}
                label="Average sale"
                icon={Wallet}
                value={data.kpis.averageSale.value}
                previous={data.kpis.averageSale.previous}
                format={format}
                weekday={weekday}
                trend={trend.average}
                details={[
                  ['Takings, with tax', format(t.takings)],
                  ['Sales', count(data.kpis.sales.value)],
                  ['Average sale', format(data.kpis.averageSale.value)],
                  [lastWeekLabel, format(data.kpis.averageSale.previous)],
                ]}
              />
            </dl>
            <p className="mt-2 text-xs text-fg-muted">
              Compared with last {weekday} up to the same time of day. Sales are after discounts and
              returns, without tax. Hover a card for the breakdown.
            </p>
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-3">
            <Reveal index={4} className="lg:col-span-2">
              <Card>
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
                <div className="flex flex-col gap-4 p-4">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <ChartTotals rows={data.chart[chartRange]} />
                    <ChartLegend />
                  </div>
                  <Suspense fallback={<Skeleton className="h-[260px] w-full rounded-md" />}>
                    <SalesChart key={chartRange} data={data.chart[chartRange]} />
                  </Suspense>
                </div>
              </Card>
            </Reveal>
            <Reveal index={5}>
              <PaceCard pace={data.pace} weekday={weekday} />
            </Reveal>
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-3">
            <Reveal index={6}>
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
            </Reveal>
            <Reveal index={7}>
              <CategoryCard categories={data.categories} />
            </Reveal>
            <Reveal index={8}>
              <PaymentSplit payments={data.payments} />
            </Reveal>
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-3">
            <Reveal index={9}>
              <LowStockCard lowStock={data.lowStock} />
            </Reveal>
            <Reveal index={10}>
              <RecentSales sales={data.recentSales} highlightId={lastSale?.id} />
            </Reveal>
            <Reveal index={11}>
              <BusiestDays days={data.chart.days} today={data.today} />
            </Reveal>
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
