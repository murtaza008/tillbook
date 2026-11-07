import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  dayCount,
  dayIn,
  daysBetween,
  endOfDayIn,
  monthsBetween,
  safeTimeZone,
  startOfDayIn,
} from '#src/lib/time.js';

describe('days in a time zone', () => {
  it('finds when a day starts and ends', () => {
    expect(startOfDayIn('2026-11-07', 'UTC').toISOString()).toBe('2026-11-07T00:00:00.000Z');
    expect(startOfDayIn('2026-11-07', 'Asia/Karachi').toISOString()).toBe(
      '2026-11-06T19:00:00.000Z',
    );
    expect(startOfDayIn('2026-11-07', 'America/New_York').toISOString()).toBe(
      '2026-11-07T05:00:00.000Z',
    );
    expect(endOfDayIn('2026-11-07', 'Asia/Karachi').toISOString()).toBe('2026-11-07T18:59:59.999Z');
    // Half-hour offsets.
    expect(startOfDayIn('2026-11-07', 'Asia/Kolkata').toISOString()).toBe(
      '2026-11-06T18:30:00.000Z',
    );
  });

  it('copes with daylight saving changes', () => {
    // New York falls back on 1 Nov 2026: that day is 25 hours long.
    const start = startOfDayIn('2026-11-01', 'America/New_York');
    const end = endOfDayIn('2026-11-01', 'America/New_York');
    expect(start.toISOString()).toBe('2026-11-01T04:00:00.000Z');
    expect((end.getTime() + 1 - start.getTime()) / 36e5).toBe(25);
    // Springs forward on 8 Mar 2026: 23 hours.
    const s2 = startOfDayIn('2026-03-08', 'America/New_York');
    const e2 = endOfDayIn('2026-03-08', 'America/New_York');
    expect((e2.getTime() + 1 - s2.getTime()) / 36e5).toBe(23);
  });

  it('says which day an instant falls on', () => {
    const instant = new Date('2026-11-07T20:30:00Z');
    expect(dayIn(instant, 'UTC')).toBe('2026-11-07');
    expect(dayIn(instant, 'Asia/Karachi')).toBe('2026-11-08');
    expect(dayIn(instant, 'America/Los_Angeles')).toBe('2026-11-07');
  });

  it('validates time zones', () => {
    expect(safeTimeZone('Europe/London')).toBe('Europe/London');
    expect(safeTimeZone('Mars/Olympus')).toBeNull();
    expect(safeTimeZone('')).toBeNull();
  });
});

describe('calendar arithmetic', () => {
  it('adds days and months across boundaries', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addMonths('2026-01', -2)).toBe('2025-11');
    expect(dayCount('2026-10-09', '2026-11-07')).toBe(29);
  });

  it('lists every day and month in a range', () => {
    expect(daysBetween('2026-10-30', '2026-11-02')).toEqual([
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
    ]);
    expect(monthsBetween('2025-12-15', '2026-02-03')).toEqual(['2025-12', '2026-01', '2026-02']);
  });
});
