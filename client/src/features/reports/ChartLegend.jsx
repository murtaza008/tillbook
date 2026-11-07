import { SERIES } from './chart-utils';

/** Legend for the sales chart: a bar swatch for net sales, a line swatch for profit. */
export function ChartLegend() {
  return (
    <div className="flex items-center gap-4 text-sm text-fg-secondary">
      <span className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="size-2.5 rounded-sm"
          style={{ background: SERIES.netSales.color }}
        />
        {SERIES.netSales.label}
      </span>
      <span className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="h-0.5 w-3.5 rounded-full"
          style={{ background: SERIES.profit.color }}
        />
        {SERIES.profit.label}
      </span>
    </div>
  );
}
