import { describe, expect, it } from 'vitest';
import {
  allocate,
  currencyDigits,
  formatMoney,
  marginPercent,
  parseMoney,
  percentOf,
  sumMinor,
  toMajorString,
} from './money.js';

describe('parseMoney', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12.50', 1250],
    ['.99', 99],
    ['1,299.00', 129900],
    [' 7 ', 700],
    ['0.005', 1],
    ['0.004', 0],
    ['-3.20', -320],
    [19.99, 1999],
    [0.1 + 0.2, 30],
  ])('parses %j as %i', (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });

  it.each(['', 'abc', '1.2.3', '12a', null, undefined, '.', '-'])('rejects %j', (input) => {
    expect(parseMoney(input)).toBeNull();
  });

  it('respects zero-digit currencies', () => {
    expect(parseMoney('1500', 0)).toBe(1500);
    expect(parseMoney('1500.6', 0)).toBe(1501);
  });
});

describe('toMajorString', () => {
  it('pads small values', () => {
    expect(toMajorString(5)).toBe('0.05');
    expect(toMajorString(1250)).toBe('12.50');
    expect(toMajorString(-99)).toBe('-0.99');
    expect(toMajorString(1500, 0)).toBe('1500');
  });

  it('round-trips with parseMoney', () => {
    for (const minor of [0, 1, 99, 100, 123456, 999999999]) {
      expect(parseMoney(toMajorString(minor))).toBe(minor);
    }
  });
});

describe('formatMoney', () => {
  it('formats USD', () => {
    expect(formatMoney(129900)).toBe('$1,299.00');
    expect(formatMoney(0)).toBe('$0.00');
  });

  it('uses the currency minor-unit digits', () => {
    expect(currencyDigits('JPY')).toBe(0);
    expect(formatMoney(1500, { currency: 'JPY', locale: 'en-US' })).toBe('¥1,500');
  });
});

describe('sumMinor', () => {
  it('adds integers', () => {
    expect(sumMinor([100, 250, -50])).toBe(300);
  });

  it('refuses floats', () => {
    expect(() => sumMinor([1.5])).toThrow(TypeError);
  });
});

describe('percentOf', () => {
  it('rounds half away from zero', () => {
    expect(percentOf(1000, 10)).toBe(100);
    expect(percentOf(999, 12.5)).toBe(125); // 124.875
    expect(percentOf(5, 50)).toBe(3); // 2.5
    expect(percentOf(-5, 50)).toBe(-3);
  });
});

describe('allocate', () => {
  it('always sums to the original amount', () => {
    const parts = allocate(100, [1, 1, 1]);
    expect(parts).toEqual([34, 33, 33]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('is proportional to weights', () => {
    expect(allocate(1000, [3000, 1000])).toEqual([750, 250]);
  });

  it('handles negative amounts and zero weights', () => {
    expect(allocate(-10, [1, 1, 1])).toEqual([-4, -3, -3]);
    expect(allocate(50, [0, 0])).toEqual([50, 0]);
    expect(allocate(50, [])).toEqual([]);
  });
});

describe('marginPercent', () => {
  it('computes margin on selling price', () => {
    expect(marginPercent(2000, 1500)).toBe(25);
    expect(marginPercent(0, 100)).toBe(0);
    expect(marginPercent(999, 600)).toBe(39.9);
  });
});
