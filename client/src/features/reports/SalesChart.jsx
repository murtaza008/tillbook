import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMoney } from '@/hooks/useMoney';
import { formatPercent } from '@/lib/format';
import { niceTicks, periodLabel, SERIES } from './chart-utils';

const GRID = 'var(--c-border)';
const TICK = { fill: 'var(--c-fg-muted)', fontSize: 12 };

function ChartTooltip({ active, payload, label }) {
  const { format } = useMoney();
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="min-w-52 rounded-lg border border-border bg-raised px-3 py-2.5 text-sm shadow-popover">
      <p className="mb-1.5 font-medium text-fg">{periodLabel(label, true)}</p>
      {Object.entries(SERIES).map(([key, s]) => (
        <p key={key} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-fg-secondary">
            <span
              aria-hidden="true"
              className={key === 'profit' ? 'h-0.5 w-3 rounded-full' : 'size-2.5 rounded-sm'}
              style={{ background: s.color }}
            />
            {s.label}
          </span>
          <span className="font-medium text-fg tabular-nums">{format(row[key])}</span>
        </p>
      ))}
      <div className="mt-1.5 flex flex-col gap-0.5 border-t border-border pt-1.5 text-fg-muted">
        <p className="flex justify-between gap-4">
          <span>Margin</span>
          <span className="tabular-nums">
            {formatPercent(row.netSales ? (row.profit / row.netSales) * 100 : 0)}
          </span>
        </p>
        <p className="flex justify-between gap-4">
          <span>Sales</span>
          <span className="tabular-nums">{row.sales}</span>
        </p>
        <p className="flex justify-between gap-4">
          <span>Average sale</span>
          <span className="tabular-nums">
            {format(row.sales ? Math.round(row.netSales / row.sales) : 0)}
          </span>
        </p>
      </div>
    </div>
  );
}

/** Net sales (bars) and profit (line) per day or month. data: [{ period, netSales, profit, sales }] */
export default function SalesChart({ data, height = 260 }) {
  const { currency } = useMoney();
  const compact = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  });
  const points = data.map((d) => ({
    ...d,
    netSalesMajor: d.netSales / 100,
    profitMajor: d.profit / 100,
  }));
  const { ticks, domain } = niceTicks(points.flatMap((p) => [p.netSalesMajor, p.profitMajor]));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart
        data={points}
        margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
        barCategoryGap="22%"
      >
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis
          dataKey="period"
          tickFormatter={(p) => periodLabel(p)}
          tick={TICK}
          tickLine={false}
          axisLine={{ stroke: GRID }}
          minTickGap={28}
          interval="preserveStartEnd"
        />
        <YAxis
          ticks={ticks}
          domain={domain}
          tickFormatter={(v) => compact.format(v)}
          tick={TICK}
          tickLine={false}
          axisLine={false}
          width={56}
        />
        <Tooltip
          content={<ChartTooltip />}
          cursor={{ fill: 'var(--c-hover)' }}
          isAnimationActive={false}
        />
        <Bar
          dataKey="netSalesMajor"
          name={SERIES.netSales.label}
          fill={SERIES.netSales.color}
          radius={[4, 4, 0, 0]}
          maxBarSize={22}
          activeBar={{ fill: 'var(--c-chart-bar-active)' }}
          animationDuration={900}
          animationEasing="ease-out"
        />
        <Line
          dataKey="profitMajor"
          name={SERIES.profit.label}
          type="linear"
          stroke={SERIES.profit.color}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--c-surface)' }}
          animationBegin={300}
          animationDuration={1200}
          animationEasing="ease-out"
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
