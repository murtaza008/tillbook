import { describe, expect, it } from 'vitest';
import { niceTicks } from './chart-utils';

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
