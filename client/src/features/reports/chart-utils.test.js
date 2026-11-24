import { describe, expect, it } from 'vitest';
import { niceTicks, hourLabel, paceSeries } from './chart-utils';

describe('niceTicks', () => {
  it('steps in round amounts that cover the data', () => {
    expect(niceTicks([322.89, 191.69, 0])).toEqual({
      ticks: [0, 100, 200, 300, 400],
      domain: [0, 400],
    });
    expect(niceTicks([12.5, 3])).toEqual({ ticks: [0, 5, 10, 15], domain: [0, 15] });
    expect(niceTicks([1840, 920]).ticks).toEqual([0, 500, 1000, 1500, 2000]);
  });

  it('goes below zero for loss-making days', () => {
    const { ticks, domain } = niceTicks([300, -40]);
    expect(ticks[0]).toBeLessThan(0);
    expect(ticks).toContain(0);
    expect(domain[1]).toBeGreaterThanOrEqual(300);
  });

  it('handles an empty period', () => {
    expect(niceTicks([0, 0])).toEqual({ ticks: [0, 1], domain: [0, 1] });
  });
});

describe('hourLabel', () => {
  it('reads like a clock', () => {
    expect([0, 9, 12, 17].map(hourLabel)).toEqual(['12am', '9am', '12pm', '5pm']);
  });
});

describe('paceSeries', () => {
  const hours = (entries, fill = 0) => {
    const out = Array(24).fill(fill);
    for (const [h, v] of Object.entries(entries)) out[h] = v;
    return out;
  };

  it('runs totals and trims to the trading hours, one hour either side', () => {
    const today = hours({ 9: 1000, 10: 500 }).map((v, h) => (h > 11 ? null : v));
    const lastWeek = hours({ 9: 400, 14: 600 });
    const points = paceSeries(today, lastWeek);
    expect(points[0].hour).toBe(8);
    expect(points.at(-1).hour).toBe(15);
    expect(points.find((p) => p.hour === 10)).toEqual({ hour: 10, today: 15, lastWeek: 4 });
    expect(points.find((p) => p.hour === 14)).toEqual({ hour: 14, today: null, lastWeek: 10 });
  });

  it('subtracts returns in the hour they happen', () => {
    const points = paceSeries(hours({ 9: 1000, 10: -200 }), hours({}));
    expect(points.find((p) => p.hour === 10).today).toBe(8);
  });
});
