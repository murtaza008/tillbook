import { lazy, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ChartColumn, ChevronsUpDown, FileSpreadsheet } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Page } from '@/components/layout/Page';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { DateRangeFilter } from '@/components/ui/DateRangeFilter';
import { EmptyState } from '@/components/ui/EmptyState';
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

function Summary({ items }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3 lg:grid-cols-6">
      {items.map(([label, value, sub]) => (
        <div key={label} className="flex flex-col gap-0.5 bg-surface px-4 py-3">
          <dt className="text-sm text-fg-muted">{label}</dt>
          <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          {sub && <dd className="text-xs text-fg-muted">{sub}</dd>}
        </div>
      ))}
    </dl>
  );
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
          ['Net sales', format(t.netSales), `${format(t.gross)} gross`],
          ['Profit', format(t.profit), `${formatPercent(t.margin)} margin`],
          ['Sales', count(t.sales), `${count(t.items)} items kept`],
          ['Discounts', format(t.discounts)],
          ['Returns', format(t.returns), `${count(t.returnCount)} returns`],
          ['Cost of goods', format(t.cost)],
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
            <SalesChart data={report.rows} height={240} />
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
                <TD className="whitespace-nowrap">{periodLabel(r.period, true)}</TD>
                <TD numeric>{r.sales}</TD>
                <TD numeric>{r.items}</TD>
                <TD numeric>{format(r.gross)}</TD>
                <TD numeric>{r.discounts ? format(-r.discounts) : '—'}</TD>
                <TD numeric>{r.returns ? format(-r.returns) : '—'}</TD>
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
                {format(-t.discounts)}
              </TD>
              <TD numeric className="border-t border-border-strong bg-subtle">
                {format(-t.returns)}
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

function ProductsView({ report, sort, onSort, search, onSearch }) {
  const { format } = useMoney();
  const t = report.totals;
  const q = search.trim().toLowerCase();
  const rows = q
    ? report.rows.filter((r) => `${r.name} ${r.sku} ${r.category}`.toLowerCase().includes(q))
    : report.rows;
  const maxShare = Math.max(0, ...report.rows.map((r) => r.share));

  return (
    <div className="flex flex-col gap-4">
      <Summary
        items={[
          ['Net sales', format(t.netSales)],
          ['Profit', format(t.profit), `${formatPercent(t.margin)} margin`],
          ['Units kept', t.quantity.toLocaleString('en-US'), `${t.returned} returned`],
          ['Products sold', t.products.toLocaleString('en-US')],
          ['Cost of goods', format(t.cost)],
          [
            'Best seller',
            report.rows[0] ? (
              <span className="block truncate text-base">{report.rows[0].name}</span>
            ) : (
              '—'
            ),
            report.rows[0] ? `${formatPercent(report.rows[0].share)} of sales` : undefined,
          ],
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
                  <Link
                    to={`/products?product=${r.product}`}
                    className="flex flex-col hover:underline"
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
                        className="block h-full rounded-sm bg-[#8E8781]"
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
