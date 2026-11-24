import { cn } from '@/lib/cn';

const TONES = {
  accent: 'text-accent',
  danger: 'text-danger',
  muted: 'text-fg-faint',
};

/**
 * A tiny trend line that draws itself in. Decorative: the numbers it summarises are always
 * shown as text nearby. `values` are plain numbers, oldest first.
 */
export function Sparkline({ values, tone = 'accent', height = 36, className }) {
  const width = 120;
  const pad = 3;
  if (!values || values.length < 2) return <div style={{ height }} className={className} />;
  const max = Math.max(...values);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const x = (i) => (i / (values.length - 1)) * width;
  const y = (v) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const line = values
    .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join('');
  const area = `${line}L${width},${height}L0,${height}Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn('block w-full overflow-visible', TONES[tone], className)}
      style={{ height }}
    >
      <path d={area} fill="currentColor" opacity="0.1" className="animate-fade-in" />
      <path
        d={line}
        pathLength="1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        strokeDasharray="1"
        className="animate-[draw-line_1.2s_var(--ease-out-expo)_both]"
      />
    </svg>
  );
}
