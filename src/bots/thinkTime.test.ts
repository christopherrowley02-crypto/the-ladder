import { describe, expect, it } from 'vitest';
import { thinkTimeMs } from './thinkTime';
import { getTimeControl } from '../core/timeControl';
import { mulberry32 } from '../core/rng';

const avg = (f: () => number, n = 400) => {
  let s = 0;
  for (let i = 0; i < n; i++) s += f();
  return s / n;
};

describe('thinkTimeMs', () => {
  const tc = getTimeControl('5+3');
  it('is fast for forced and obvious moves, slower for complex ones', () => {
    const rng = mulberry32(3);
    const base = { tc, clockMs: 240_000, incMs: 3000, ply: 30, rng };
    const forced = avg(() => thinkTimeMs({ ...base, complexity: 'forced' }));
    const obvious = avg(() => thinkTimeMs({ ...base, complexity: 'obvious' }));
    const complex = avg(() => thinkTimeMs({ ...base, complexity: 1.8 }));
    expect(forced).toBeLessThan(obvious);
    expect(obvious).toBeLessThan(complex);
    expect(complex).toBeGreaterThan(5000);
  });
  it('never uses more than a quarter of the clock and hurries when low', () => {
    const rng = mulberry32(9);
    for (let i = 0; i < 200; i++) {
      const t = thinkTimeMs({ tc, clockMs: 8000, incMs: 0, ply: 60, complexity: 2.5, rng });
      expect(t).toBeLessThanOrEqual(2000);
    }
  });
  it('scales with the time control', () => {
    const rng = mulberry32(5);
    const bullet = avg(() => thinkTimeMs({ tc: getTimeControl('1+0'), clockMs: 50_000, incMs: 0, ply: 20, complexity: 1, rng }));
    const rapid = avg(() => thinkTimeMs({ tc: getTimeControl('15+10'), clockMs: 800_000, incMs: 10_000, ply: 20, complexity: 1, rng }));
    expect(rapid).toBeGreaterThan(bullet * 8);
  });
});
