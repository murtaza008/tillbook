/**
 * Calendar days in a time zone. Reports group sales by the day they happened where the
 * shop is, not by UTC day, so "Tuesday" means the shop's Tuesday.
 * Days are "YYYY-MM-DD" strings; months are "YYYY-MM".
 */

/** A valid IANA time zone, or null. */
export function safeTimeZone(tz) {
  if (!tz) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return null;
  }
}

const partsCache = new Map();
function formatter(tz) {
  if (!partsCache.has(tz)) {
    partsCache.set(
      tz,
      new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    );
  }
  return partsCache.get(tz);
}

function wallClock(date, tz) {
  const parts = Object.fromEntries(
    formatter(tz)
      .formatToParts(date)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, Number(p.value)]),
  );
  return parts;
}

/** Offset of `tz` from UTC at `date`, in ms (Karachi → +5h). */
function offsetMs(date, tz) {
  const p = wallClock(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** The instant a day starts in `tz` (handles DST: re-checks the offset at the result). */
export function startOfDayIn(day, tz) {
  const [y, m, d] = day.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d);
  let instant = guess - offsetMs(new Date(guess), tz);
  instant = guess - offsetMs(new Date(instant), tz);
  return new Date(instant);
}

/** The last millisecond of a day in `tz`. */
export const endOfDayIn = (day, tz) => new Date(startOfDayIn(addDays(day, 1), tz).getTime() - 1);

/** The calendar day an instant falls on in `tz`. */
export function dayIn(date, tz) {
  const p = wallClock(date, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Calendar arithmetic on day strings (no time zone involved). */
export function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** Every day from `from` to `to`, inclusive. */
export function daysBetween(from, to) {
  const days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

/** Every month touched by `from`…`to`, inclusive. */
export function monthsBetween(from, to) {
  const months = [];
  for (let month = from.slice(0, 7); month <= to.slice(0, 7); month = addMonths(month, 1)) {
    months.push(month);
  }
  return months;
}

/** Whole days from `from` to `to` (to − from). */
export function dayCount(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
}
