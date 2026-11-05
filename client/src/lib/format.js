const dateFmt = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const dateTimeFmt = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const relativeFmt = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

const toDate = (value) => (value instanceof Date ? value : new Date(value));

const percentFmt = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** 65 → "65.0%", 61.14 → "61.1%". Always one decimal so columns line up. */
export function formatPercent(value) {
  return value === null || value === undefined ? '—' : `${percentFmt.format(value)}%`;
}

export function formatDate(value) {
  return value ? dateFmt.format(toDate(value)) : '—';
}

export function formatDateTime(value) {
  return value ? dateTimeFmt.format(toDate(value)) : '—';
}

const UNITS = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** "5 minutes ago", "yesterday", "just now". */
export function formatRelative(value, now = Date.now()) {
  if (!value) return '—';
  const seconds = Math.round((toDate(value).getTime() - now) / 1000);
  if (Math.abs(seconds) < 45) return 'just now';
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return relativeFmt.format(Math.round(seconds / size), unit);
  }
  return relativeFmt.format(Math.round(seconds / 60), 'minute');
}
