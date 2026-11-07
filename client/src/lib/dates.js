/**
 * Date ranges for list filters. The URL keeps a preset ("7d") or custom days
 * ("2026-11-01".."2026-11-07"); the API gets exact instants for the start and end of those
 * days in this browser's time zone, so "Today" means the shop's today, not UTC's.
 */

export const RANGE_PRESETS = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom dates' },
];

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** "2026-11-07" → local Date at midnight (not UTC midnight). */
export function parseDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  // Reject dates that roll over (2026-02-30 → March 2).
  return date.getMonth() === Number(match[2]) - 1 && date.getDate() === Number(match[3])
    ? date
    : null;
}

/** Local Date → "2026-11-07". */
export function toDay(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * { range, from, to } from the URL → { from, to } ISO instants for the API (either may be
 * missing). `now` is injectable for tests.
 */
export function rangeToInstants({ range = 'all', from = '', to = '' }, now = new Date()) {
  const today = startOfDay(now);
  let start = null;
  let end = null;
  switch (range) {
    case 'today':
      start = today;
      end = endOfDay(today);
      break;
    case 'yesterday':
      start = addDays(today, -1);
      end = endOfDay(start);
      break;
    case '7d':
      start = addDays(today, -6);
      end = endOfDay(today);
      break;
    case '30d':
      start = addDays(today, -29);
      end = endOfDay(today);
      break;
    case 'month':
      start = new Date(today.getFullYear(), today.getMonth(), 1);
      end = endOfDay(today);
      break;
    case 'custom': {
      const f = parseDay(from);
      const t = parseDay(to);
      start = f;
      end = t ? endOfDay(t) : null;
      break;
    }
    default:
      break;
  }
  return {
    ...(start ? { from: start.toISOString() } : {}),
    ...(end ? { to: end.toISOString() } : {}),
  };
}

/**
 * { range, from, to } → { from, to } calendar days ("2026-11-07") for reports, which need a
 * bounded period. "All time" and incomplete custom ranges fall back to the last 30 days.
 */
export function rangeToDays({ range = '30d', from = '', to = '' }, now = new Date()) {
  const today = startOfDay(now);
  const span = (start) => ({ from: toDay(start), to: toDay(today) });
  switch (range) {
    case 'today':
      return span(today);
    case 'yesterday': {
      const day = toDay(addDays(today, -1));
      return { from: day, to: day };
    }
    case '7d':
      return span(addDays(today, -6));
    case 'month':
      return span(new Date(today.getFullYear(), today.getMonth(), 1));
    case 'custom': {
      const f = parseDay(from);
      const t = parseDay(to);
      // Typed the wrong way round: swap rather than refuse.
      if (f && t)
        return f <= t ? { from: toDay(f), to: toDay(t) } : { from: toDay(t), to: toDay(f) };
      if (f) return { from: toDay(f), to: toDay(today) };
      return span(addDays(today, -29));
    }
    default:
      return span(addDays(today, -29));
  }
}

const weekdayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'long' });

/** "2026-11-07" → "Saturday". */
export const weekdayName = (day) => weekdayFmt.format(parseDay(day));
