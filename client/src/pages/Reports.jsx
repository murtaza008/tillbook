import { lazy, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ChartColumn, ChevronsUpDown, FileSpreadsheet } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Page } from '@/components/layout/Page';
import { Alert } from '@/components/ui/Alert';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { DateRangeFilter } from '@/components/ui/DateRangeFilter';
import { EmptyState } from '@/components/ui/EmptyState';
import { HoverCard, HoverCardHeader, HoverCardRows } from '@/components/ui/HoverCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { SearchInput } from '@/components/ui/SearchInput';
import { Skeleton } from '@/components/ui/Skeleton';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from '@/components/ui/Table';
import { Segmented } from '@/components/ui/Segmented';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { browserTimeZone, productReportQuery, salesReportQuery } from '@/features/reports/api';
import { ChartLegend } from '@/features/reports/ChartLegend';
import { periodLabel } from '@/features/reports/chart-utils';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { useListParams } from '@/hooks/useListParams';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';
import { parseDay, rangeToDays } from '@/lib/dates';
import { downloadFile } from '@/lib/download';
import { formatDate, formatPercent } from '@/lib/format';

const SalesChart = lazy(() => import('@/features/reports/SalesChart'));

/**
 * The period's headline numbers. Numbers count up; hovering a card says how the number is
 * worked out and what it's made of.
 * items: [{ label, value, format?, sub?, help?, rows? }] (value: a number, or any node)
 */
function Summary({ items }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {items.map(({ label, value, format, sub, help, rows }, index) => (
        <HoverCard
          key={label}
          disabled={!help && !rows}
          content={
            <div className="flex flex-col">
              <HoverCardHeader title={label} meta={help} />
              {rows && <HoverCardRows rows={rows} />}
            </div>
          }
        >
          <div
            className="flex animate-rise-in flex-col gap-0.5 rounded-lg border border-border bg-surface px-4 py-3 shadow-card transition-[border-color,box-shadow] duration-200 hover:border-border-strong hover:shadow-lift"
            style={{ animationDelay: `${index * 50}ms` }}
          >
            <dt className="text-sm text-fg-muted">{label}</dt>
            <dd className="min-w-0 text-lg font-semibold tabular-nums">
              {typeof value === 'number' ? <AnimatedNumber value={value} format={format} /> : value}
            </dd>
            {sub && <dd className="text-xs text-fg-muted">{sub}</dd>}
          </div>
        </HoverCard>
      ))}
    </dl>
  );
}

/** Everything behind one row of the sales report, for its hover card. */
function periodRows(r, format) {
  return [
    ['Sales', r.sales],
    ['Items kept', r.items],
    ['Gross', format(r.gross)],
    ['Discounts', format(-r.discounts || 0)],
    [`Returns (${r.returnCount})`, format(-r.returns || 0)],
    ['Net sales', format(r.netSales)],
    ['Cost of goods', format(-r.cost || 0)],
    ['Profit', format(r.profit)],
    ['Margin', r.netSales ? formatPercent(r.margin) : '—'],
    ['Average sale', format(r.sales ? Math.round(r.netSales / r.sales) : 0)],
    ['Takings, with tax', format(r.takings)],
    ['Refunded to customers', format(r.refunded)],
  ];
}

function TableSkeleton() {
  return <Skeleton className="h-96 rounded-lg" aria-hidden="true" />;
}

function SalesView({ report, unit, onUnit }) {
  const { format } = useMoney();
  const t = report.totals;
  const count = (n) => n.toLocaleString('en-US');
  const rows = [...report.rows].reverse();

  return (
    <div className="flex flex-col gap-4">
      <Summary
        items={[
          {
            label: 'Net sales',
            value: t.netSales,
            format,
            sub: `${format(t.gross)} gross`,
            help: 'Gross, less discounts and returns, without tax',
            rows: [
              ['Gross', format(t.gross)],
              ['Discounts', format(-t.discounts || 0)],
              ['Returns', format(-t.returns || 0)],
              ['Net sales', format(t.netSales)],
            ],
          },
          {
            label: 'Profit',
            value: t.profit,
            format,
            sub: `${formatPercent(t.margin)} margin`,
            help: 'Net sales less what the items cost on the day they sold',
            rows: [
              ['Net sales', format(t.netSales)],
              ['Cost of goods', format(-t.cost || 0)],
              ['Profit', format(t.profit)],
              ['Margin', formatPercent(t.margin)],
            ],
          },
          {
            label: 'Sales',
            value: t.sales,
            format: count,
            sub: `${count(t.items)} items kept`,
            rows: [
              ['Invoices', count(t.sales)],
              ['Items kept', count(t.items)],
              ['Average sale', format(t.sales ? Math.round(t.netSales / t.sales) : 0)],
              ['Takings, with tax', format(t.takings)],
            ],
          },
          {
            label: 'Discounts',
            value: t.discounts,
            format,
            help: 'Line and whole-cart discounts given at the till',
            rows: [['Share of gross', formatPercent(t.gross ? (t.discounts / t.gross) * 100 : 0)]],
          },
          {
            label: 'Returns',
            value: t.returns,
            format,
            sub: `${count(t.returnCount)} returns`,
            help: 'Counted on the day of the return, not of the sale',
            rows: [
              ['Returns', count(t.returnCount)],
              ['Net value returned', format(t.returns)],
              ['Refunded, with tax', format(t.refunded)],
            ],
          },
          {
            label: 'Cost of goods',
            value: t.cost,
            format,
            help: 'Buying price at the time of each sale, less returned items',
          },
        ]}
      />

      <Card>
        <CardHeader
          title="Net sales and profit"
          actions={
            <Segmented
              aria-label="Group by"
              value={unit}
              onValueChange={onUnit}
              options={[
                { value: 'day', label: 'By day' },
                { value: 'month', label: 'By month' },
              ]}
            />
          }
        />
        <div className="flex flex-col gap-3 p-4">
          <ChartLegend />
          <Suspense fallback={<Skeleton className="h-[240px] rounded-md" />}>
            <SalesChart key={unit} data={report.rows} height={240} />
          </Suspense>
        </div>
      </Card>

      {/* Scrolls on its own, so it takes keyboard focus for scrolling. */}
      <TableContainer
        className="max-h-[70vh]"
        tabIndex={0}
        role="region"
        aria-label={unit === 'month' ? 'Sales by month, scrollable' : 'Sales by day, scrollable'}
      >
        <Table aria-label={unit === 'month' ? 'Sales by month' : 'Sales by day'}>
          <THead>
            <tr>
              <TH>{unit === 'month' ? 'Month' : 'Date'}</TH>
              <TH align="right">Sales</TH>
              <TH align="right">Items</TH>
              <TH align="right">Gross</TH>
              <TH align="right">Discounts</TH>
              <TH align="right">Returns</TH>
              <TH align="right">Net sales</TH>
              <TH align="right">Cost</TH>
              <TH align="right">Profit</TH>
              <TH align="right">Margin</TH>
            </tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <TR
                key={r.period}
                className={r.sales === 0 && r.returnCount === 0 ? 'text-fg-muted' : undefined}
              >
                <TD className="whitespace-nowrap">
                  <HoverCard
                    side="right"
                    content={
                      <div className="flex flex-col">
                        <HoverCardHeader title={periodLabel(r.period, true)} />
                        <HoverCardRows rows={periodRows(r, format)} />
                      </div>
                    }
                  >
                    <span className="cursor-default underline decoration-border-strong decoration-dotted underline-offset-4">
                      {periodLabel(r.period, true)}
                    </span>
                  </HoverCard>
                </TD>
                <TD numeric>{r.sales}</TD>
                <TD numeric>{r.items}</TD>
                <TD numeric>{format(r.gross)}</TD>
                <TD numeric>{r.discounts ? format(-r.discounts || 0) : '—'}</TD>
                <TD numeric>{r.returns ? format(-r.returns || 0) : '—'}</TD>
                <TD numeric className="font-medium">
                  {format(r.netSales)}
                </TD>
                <TD numeric>{format(r.cost)}</TD>
                <TD numeric className={r.profit < 0 ? 'text-danger' : undefined}>
                  {format(r.profit)}
                </TD>
                <TD numeric>{r.netSales ? formatPercent(r.margin) : '—'}</TD>
              </TR>
            ))}
          </TBody>
          <tfoot className="sticky bottom-0">
            <tr className="font-semibold">
              <TD className="border-t border-border-strong bg-subtle">Total</TD>
              <TD numeric className="border-t border-border-strong bg-subtle">
                {t.sales}
              </TD>
              <TD numeric className="border-t border-border-strong bg-subtle">
                {t.items}
              </TD>
              <TD numeric className="border-t border-border-strong bg-subtle">
                {format(t.gross)}
              </TD>
              <TD numeric className="border-t border-border-strong bg-subtle">
                {format(-t.discounts || 0)}
              </TD>
              <TD numeric className="border-t border-border-strong bg-subtle">
                {format(-t.returns || 0)}
              </TD>
              <TD numeric className="border-t border-border-strong bg-subtle">
                {format(t.netSales)}
              </TD>
              <TD numeric className="border-t border-border-strong bg-subtle">
                {format(t.cost)}
              </TD>
              <TD numeric className="border-t border-border-strong bg-subtle">
                {format(t.profit)}
              </TD>
              <TD numeric className="border-t border-border-strong bg-subtle">
                {formatPercent(t.margin)}
              </TD>
            </tr>
          </tfoot>
        </Table>
      </TableContainer>
    </div>
  );
}

const PRODUCT_COLUMNS = [
  ['name', 'Product', 'left'],
  ['quantity', 'Net qty', 'right'],
  ['returned', 'Returned', 'right'],
  ['netSales', 'Net sales', 'right'],
  ['profit', 'Profit', 'right'],
  ['margin', 'Margin', 'right'],
];

function SortHeader({ column, label, align, sort, onSort }) {
  const active = sort.replace(/^-/, '') === column;
  const desc = sort.startsWith('-');
  const Icon = !active ? ChevronsUpDown : desc ? ArrowDown : ArrowUp;
  return (
    <TH align={align} aria-sort={active ? (desc ? 'descending' : 'ascending') : undefined}>
      <button
        type="button"
        onClick={() => onSort(active && desc ? column : `-${column}`)}
        className={cn(
          '-mx-1 inline-flex items-center gap-1 rounded-sm px-1 py-0.5 hover:text-fg',
          active && 'text-fg',
          align === 'right' && 'flex-row-reverse',
        )}
      >
        {label}
        <Icon
          size={13}
          strokeWidth={1.75}
          aria-hidden="true"
          className={cn(!active && 'text-fg-faint')}
        />
      </button>
    </TH>
  );
}

/** Everything about one product's line in the report, on hover. */
function ProductRowPreview({ r }) {
  const { format } = useMoney();
  return (
    <div className="flex flex-col">
      <HoverCardHeader title={r.name} meta={[r.sku, r.category].filter(Boolean).join(' · ')} />
      <HoverCardRows
        rows={[
          ['Sold', r.sold],
          ['Returned', r.returned],
          ['Net sales', format(r.netSales)],
          ['Cost', format(-r.cost || 0)],
          ['Profit', format(r.profit)],
          ['Margin', formatPercent(r.margin)],
          ['Share of sales', formatPercent(r.share)],
          ['In stock now', r.deleted ? 'Deleted' : (r.stock ?? '—')],
        ]}
      />
    </div>
  );
}

function ProductsView({ report, sort, onSort, search, onSearch }) {
  const { format } = useMoney();
  const t = report.totals;
  const q = search.trim().toLowerCase();
  const rows = q
    ? report.rows.filter((r) => `${r.name} ${r.sku} ${r.category}`.toLowerCase().includes(q))
    : report.rows;
  const maxShare = Math.max(0, ...report.rows.map((r) => r.share));
  const count = (n) => n.toLocaleString('en-US');

  return (
    <div className="flex flex-col gap-4">
      <Summary
        items={[
          { label: 'Net sales', value: t.netSales, format },
          {
            label: 'Profit',
            value: t.profit,
            format,
            sub: `${formatPercent(t.margin)} margin`,
            help: 'Net sales less the cost on the day each item sold',
          },
          {
            label: 'Units kept',
            value: t.quantity,
            format: count,
            sub: `${t.returned} returned`,
            rows: [
              ['Sold', count(t.sold)],
              ['Returned', count(t.returned)],
              ['Kept', count(t.quantity)],
            ],
          },
          { label: 'Products sold', value: t.products, format: count },
          { label: 'Cost of goods', value: t.cost, format },
          {
            label: 'Best seller',
            value: report.rows[0] ? (
              <span className="block truncate text-base">{report.rows[0].name}</span>
            ) : (
              '—'
            ),
            sub: report.rows[0] ? `${formatPercent(report.rows[0].share)} of sales` : undefined,
            rows: report.rows[0] && [
              ['Net sales', format(report.rows[0].netSales)],
              ['Units kept', count(report.rows[0].quantity)],
              ['Profit', format(report.rows[0].profit)],
            ],
          },
        ]}
      />
      <SearchInput
        value={search}
        onChange={onSearch}
        placeholder="Filter by product, SKU or category"
        aria-label="Filter products"
        delay={100}
      />
      <TableContainer
        className="max-h-[70vh]"
        tabIndex={0}
        role="region"
        aria-label="Product performance, scrollable"
      >
        <Table aria-label="Product performance">
          <THead>
            <tr>
              {PRODUCT_COLUMNS.map(([column, label, align]) => (
                <SortHeader
                  key={column}
                  column={column}
                  label={label}
                  align={align}
                  sort={sort}
                  onSort={onSort}
                />
              ))}
              <TH align="right">Cost</TH>
              <TH className="w-40">Share of sales</TH>
            </tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <TR key={r.product}>
                <TD className="py-2">
                  <HoverCard side="right" content={<ProductRowPreview r={r} />}>
                    <Link
                      to={`/products?product=${r.product}`}
                      className="flex w-fit flex-col hover:underline"
                    >
                      <span>
                        {r.name}
                        {r.deleted && <span className="ml-2 text-xs text-fg-muted">(deleted)</span>}
                      </span>
                      <span className="text-xs text-fg-muted">
                        <span className="font-mono">{r.sku}</span>
                        {r.category && ` · ${r.category}`}
                      </span>
                    </Link>
                  </HoverCard>
                </TD>
                <TD numeric className="font-medium">
                  {r.quantity}
                </TD>
                <TD numeric className={r.returned ? 'text-warning' : 'text-fg-muted'}>
                  {r.returned || '—'}
                </TD>
                <TD numeric className="font-medium">
                  {format(r.netSales)}
                </TD>
                <TD numeric className={r.profit < 0 ? 'text-danger' : undefined}>
                  {format(r.profit)}
                </TD>
                <TD numeric>{formatPercent(r.margin)}</TD>
                <TD numeric className="text-fg-secondary">
                  {format(r.cost)}
                </TD>
                <TD>
                  <span className="flex items-center gap-2">
                    <span
                      className="h-1.5 flex-1 overflow-hidden rounded-sm bg-subtle"
                      aria-hidden="true"
                    >
                      <span
                        className="block h-full origin-left animate-[bar-grow_900ms_var(--ease-out-expo)_both] rounded-sm bg-chart-bar"
                        style={{ width: `${maxShare ? (r.share / maxShare) * 100 : 0}%` }}
                      />
                    </span>
                    <span className="w-12 text-right text-sm tabular-nums">
                      {formatPercent(r.share)}
                    </span>
                  </span>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableContainer>
      {q && rows.length === 0 && (
        <p className="text-center text-fg-muted">No product in this report matches “{search}”.</p>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const tz = browserTimeZone();
  const [, setSearch] = useSearchParams();
  const [params, setParams] = useListParams({
    view: '',
    range: '',
    from: '',
    to: '',
    unit: '',
    sort: '-netSales',
    filter: '',
  });
  const view = params.view || 'sales';
  const unit = params.unit || 'day';
  const days = rangeToDays({ range: params.range || '30d', from: params.from, to: params.to });

  const sales = useQuery({
    ...salesReportQuery({ ...days, tz, unit }),
    enabled: view === 'sales',
  });
  const products = useQuery({
    ...productReportQuery({ ...days, tz, sort: params.sort }),
    enabled: view === 'products',
  });
  const active = view === 'sales' ? sales : products;

  const [exportXlsx, exporting] = useAsyncAction(
    () =>
      view === 'sales'
        ? downloadFile(
            '/reports/sales.xlsx',
            { ...days, tz, unit },
            `sales-${days.from}-to-${days.to}.xlsx`,
          )
        : downloadFile(
            '/reports/products.xlsx',
            { ...days, tz, sort: params.sort },
            `products-${days.from}-to-${days.to}.xlsx`,
          ),
    { toastId: 'export' },
  );

  const period =
    days.from === days.to
      ? formatDate(parseDay(days.from))
      : `${formatDate(parseDay(days.from))} – ${formatDate(parseDay(days.to))}`;
  const empty =
    active.data &&
    (view === 'sales'
      ? active.data.totals.sales + active.data.totals.returnCount === 0
      : active.data.rows.length === 0);

  return (
    <Page>
      <PageHeader
        title="Reports"
        description="Sales, returns, cost and profit for any period. Export to Excel for your accountant."
        actions={
          <Button onClick={() => exportXlsx()} loading={exporting} disabled={!active.data}>
            <FileSpreadsheet strokeWidth={1.75} />
            Export to Excel
          </Button>
        }
      />

      <Tabs
        className="flex flex-col gap-4"
        value={view}
        onValueChange={(next) =>
          setSearch(
            (prev) => {
              const p = new URLSearchParams(prev);
              if (next === 'sales') p.delete('view');
              else p.set('view', next);
              return p;
            },
            { replace: true },
          )
        }
      >
        <TabsList>
          <TabsTrigger value="sales">Sales</TabsTrigger>
          <TabsTrigger value="products">Products</TabsTrigger>
        </TabsList>

        {/* The open tab's panel: filters, then the report. */}
        <TabsContent value={view} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DateRangeFilter
              value={params}
              onChange={setParams}
              defaultRange="30d"
              allowAll={false}
            />
            <span className="text-sm text-fg-muted">
              {period} · {tz.replace(/_/g, ' ')}
            </span>
          </div>

          {active.isError && !active.data ? (
            <Alert title="The report couldn’t be loaded">
              {active.error.message}{' '}
              <Button variant="link" onClick={() => active.refetch()}>
                Try again
              </Button>
            </Alert>
          ) : !active.data ? (
            <TableSkeleton />
          ) : empty ? (
            <EmptyState
              icon={ChartColumn}
              title="Nothing sold in this period"
              description="Choose a longer period, or make a sale at the till."
            />
          ) : view === 'sales' ? (
            <SalesView
              report={active.data}
              unit={unit}
              onUnit={(u) => setParams({ unit: u === 'day' ? '' : u })}
            />
          ) : (
            <ProductsView
              report={active.data}
              sort={params.sort}
              onSort={(sort) => setParams({ sort })}
              search={params.filter}
              onSearch={(filter) => setParams({ filter })}
            />
          )}
        </TabsContent>
      </Tabs>
    </Page>
  );
}
