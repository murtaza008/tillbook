import { describe, expect, it } from 'vitest';
import { parseDay, rangeToDays, rangeToInstants, toDay } from './dates';

// 7 Nov 2026, 15:30 local time.
const now = new Date(2026, 10, 7, 15, 30);
const local = (y, m, d, h = 0, min = 0, s = 0, ms = 0) =>
  new Date(y, m - 1, d, h, min, s, ms).toISOString();

describe('rangeToInstants', () => {
  it('turns presets into local day boundaries', () => {
    expect(rangeToInstants({ range: 'today' }, now)).toEqual({
      from: local(2026, 11, 7),
      to: local(2026, 11, 7, 23, 59, 59, 999),
    });
    expect(rangeToInstants({ range: 'yesterday' }, now)).toEqual({
      from: local(2026, 11, 6),
      to: local(2026, 11, 6, 23, 59, 59, 999),
    });
    expect(rangeToInstants({ range: '7d' }, now).from).toBe(local(2026, 11, 1));
    expect(rangeToInstants({ range: '30d' }, now).from).toBe(local(2026, 10, 9));
    expect(rangeToInstants({ range: 'month' }, now).from).toBe(local(2026, 11, 1));
    expect(rangeToInstants({ range: 'all' }, now)).toEqual({});
  });

  it('handles custom days, open-ended or not', () => {
    expect(rangeToInstants({ range: 'custom', from: '2026-10-01', to: '2026-10-31' }, now)).toEqual(
      {
        from: local(2026, 10, 1),
        to: local(2026, 10, 31, 23, 59, 59, 999),
      },
    );
    expect(rangeToInstants({ range: 'custom', from: '2026-10-01' }, now)).toEqual({
      from: local(2026, 10, 1),
    });
    expect(rangeToInstants({ range: 'custom', from: 'nonsense' }, now)).toEqual({});
  });
});

describe('day strings', () => {
  it('round-trips local days', () => {
    expect(toDay(parseDay('2026-02-28'))).toBe('2026-02-28');
    expect(parseDay('2026-13-01')).toBeNull();
    expect(parseDay('2026-02-30')).toBeNull();
    expect(parseDay('')).toBeNull();
  });
});

describe('rangeToDays', () => {
  it('turns presets into calendar days for reports', () => {
    expect(rangeToDays({ range: 'today' }, now)).toEqual({ from: '2026-11-07', to: '2026-11-07' });
    expect(rangeToDays({ range: 'yesterday' }, now)).toEqual({
      from: '2026-11-06',
      to: '2026-11-06',
    });
    expect(rangeToDays({ range: '7d' }, now)).toEqual({ from: '2026-11-01', to: '2026-11-07' });
    expect(rangeToDays({ range: 'month' }, now)).toEqual({ from: '2026-11-01', to: '2026-11-07' });
    expect(rangeToDays({}, now)).toEqual({ from: '2026-10-09', to: '2026-11-07' });
    expect(rangeToDays({ range: 'all' }, now)).toEqual({ from: '2026-10-09', to: '2026-11-07' });
  });

  it('keeps valid custom days and repairs the rest', () => {
    expect(rangeToDays({ range: 'custom', from: '2026-01-01', to: '2026-01-31' }, now)).toEqual({
      from: '2026-01-01',
      to: '2026-01-31',
    });
    expect(rangeToDays({ range: 'custom', from: '2026-10-01' }, now)).toEqual({
      from: '2026-10-01',
      to: '2026-11-07',
    });
    expect(rangeToDays({ range: 'custom', from: '2026-12-01', to: '2026-01-01' }, now)).toEqual({
      from: '2026-01-01',
      to: '2026-12-01',
    });
  });
});
