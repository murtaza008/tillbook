import { parseDay } from '@/lib/dates';

// Net sales as soft accent bars, profit as a warm line on top; both are CSS variables so
// they follow the theme. Both are money, so they share one axis.
export const SERIES = {
  netSales: { label: 'Net sales', color: 'var(--c-chart-bar)' },
  profit: { label: 'Profit', color: 'var(--c-chart-line)' },
};

const dayFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('en-US', { month: 'short' });
const longDayFmt = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const longMonthFmt = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });

/** "2026-11-07" → "Nov 7" (long: "Sat, Nov 7, 2026"); "2026-11" → "Nov" (long: "November 2026"). */
export function periodLabel(period, long = false) {
  if (period.length === 7) {
    return (long ? longMonthFmt : monthFmt).format(parseDay(`${period}-01`));
  }
  return (long ? longDayFmt : dayFmt).format(parseDay(period));
}

/**
 * Round axis ticks for money: steps of 1, 2, 2.5 or 5 × a power of ten, covering the data
 * (including negative profit days). Returns { ticks, domain }.
 */
export function niceTicks(values, count = 4) {
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  if (max === min) return { ticks: [0, 1], domain: [0, 1] };
  const rough = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(Math.round(t * 100) / 100);
  return { ticks, domain: [lo, hi] };
}

/** "9am", "12pm", "5pm". */
export const hourLabel = (h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;

/** Running totals hour by hour, trimmed to the hours the shop actually trades. */
export function paceSeries(today, lastWeek) {
  const traded = (values) => values.map((v, h) => (v ? h : -1)).filter((h) => h >= 0);
  const hours = [...traded(today), ...traded(lastWeek)];
  const start = Math.max(0, (hours.length ? Math.min(...hours) : 8) - 1);
  const end = Math.min(23, (hours.length ? Math.max(...hours) : 18) + 1);
  let runToday = 0;
  let runLast = 0;
  const points = [];
  for (let h = 0; h <= end; h += 1) {
    runLast += lastWeek[h] ?? 0;
    if (today[h] !== null) runToday += today[h];
    if (h >= start) {
      points.push({
        hour: h,
        today: today[h] === null ? null : runToday / 100,
        lastWeek: runLast / 100,
      });
    }
  }
  return points;
}
