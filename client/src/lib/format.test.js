import { describe, expect, it } from 'vitest';
import { formatDate, formatPercent, formatRelative } from './format';

describe('format', () => {
  const now = new Date('2026-11-06T12:00:00Z').getTime();

  it('formats relative times', () => {
    expect(formatRelative(now - 10_000, now)).toBe('just now');
    expect(formatRelative(now - 5 * 60_000, now)).toBe('5 minutes ago');
    expect(formatRelative(now - 26 * 3600_000, now)).toBe('yesterday');
    expect(formatRelative(null, now)).toBe('—');
  });

  it('formats percentages with one decimal', () => {
    expect(formatPercent(65)).toBe('65.0%');
    expect(formatPercent(61.14)).toBe('61.1%');
    expect(formatPercent(-3)).toBe('-3.0%');
    expect(formatPercent(null)).toBe('—');
  });

  it('formats dates', () => {
    expect(formatDate('2026-03-09T10:00:00Z')).toBe('Mar 9, 2026');
    expect(formatDate(null)).toBe('—');
  });
});
