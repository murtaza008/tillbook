import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useMoney } from '@/hooks/useMoney';
import { hourLabel, niceTicks } from './chart-utils';

const TICK = { fill: 'var(--c-fg-muted)', fontSize: 12 };

function PaceTooltip({ active, payload, weekday }) {
  const { format } = useMoney();
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const diff = row.today === null ? null : row.today - row.lastWeek;
  return (
    <div className="min-w-48 rounded-lg border border-border bg-raised px-3 py-2.5 text-sm shadow-popover">
      <p className="mb-1.5 font-medium">By {hourLabel((row.hour + 1) % 24)}</p>
      <p className="flex justify-between gap-4">
        <span className="flex items-center gap-1.5 text-fg-secondary">
          <span className="size-2 rounded-full bg-accent" aria-hidden="true" />
          Today
        </span>
        <span className="font-medium tabular-nums">
          {row.today === null ? 'Not yet' : format(Math.round(row.today * 100))}
        </span>
      </p>
      <p className="flex justify-between gap-4">
        <span className="flex items-center gap-1.5 text-fg-secondary">
          <span className="h-0.5 w-2.5 bg-fg-faint" aria-hidden="true" />
          Last {weekday}
        </span>
        <span className="font-medium tabular-nums">{format(Math.round(row.lastWeek * 100))}</span>
      </p>
      {diff !== null && (
        <p className="mt-1 flex justify-between gap-4 border-t border-border pt-1 text-fg-muted">
          <span>{diff >= 0 ? 'Ahead by' : 'Behind by'}</span>
          <span className={diff >= 0 ? 'text-accent tabular-nums' : 'text-danger tabular-nums'}>
            {format(Math.round(Math.abs(diff) * 100))}
          </span>
        </p>
      )}
    </div>
  );
}

/** Today's running net sales against the whole of the same weekday last week. */
export default function PaceChart({ points, weekday, height = 210 }) {
  const { currency } = useMoney();
  const compact = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  });
  const { ticks, domain } = niceTicks(points.flatMap((p) => [p.today ?? 0, p.lastWeek]));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <XAxis
          dataKey="hour"
          tickFormatter={hourLabel}
          tick={TICK}
          tickLine={false}
          axisLine={{ stroke: 'var(--c-border)' }}
          minTickGap={24}
        />
        <YAxis
          ticks={ticks}
          domain={domain}
          tickFormatter={(v) => compact.format(v)}
          tick={TICK}
          tickLine={false}
          axisLine={false}
          width={52}
        />
        <Tooltip
          content={<PaceTooltip weekday={weekday} />}
          cursor={{ stroke: 'var(--c-border-strong)' }}
          isAnimationActive={false}
        />
        <Line
          dataKey="lastWeek"
          type="monotone"
          stroke="var(--c-fg-faint)"
          strokeWidth={1.5}
          strokeDasharray="4 4"
          dot={false}
          activeDot={{ r: 3, fill: 'var(--c-fg-faint)', stroke: 'var(--c-surface)' }}
          animationDuration={1000}
          animationEasing="ease-out"
        />
        <Area
          dataKey="today"
          type="monotone"
          stroke="var(--c-accent)"
          strokeWidth={2}
          fill="var(--c-accent)"
          fillOpacity={0.1}
          connectNulls={false}
          dot={false}
          activeDot={{ r: 4, fill: 'var(--c-accent)', stroke: 'var(--c-surface)', strokeWidth: 2 }}
          animationDuration={1200}
          animationEasing="ease-out"
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
