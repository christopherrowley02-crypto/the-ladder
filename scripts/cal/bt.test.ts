import { describe, expect, it } from 'vitest';
import { fitElo, type Result } from './bt';

function simulate(true_: Record<string, number>, pairs: Array<[string, string]>, n: number): Result[] {
  let s = 42;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const out: Result[] = [];
  for (const [a, b] of pairs)
    for (let i = 0; i < n; i++) {
      const e = 1 / (1 + Math.pow(10, (true_[b]! - true_[a]!) / 400));
      const u = rnd();
      out.push({ a, b, score: u < e - 0.05 ? 1 : u < e + 0.05 ? 0.5 : 0 });
    }
  return out;
}

describe('fitElo', () => {
  it('recovers rating differences from simulated games', () => {
    const truth = { a: 1000, b: 1100, c: 1250, d: 1400 };
    const res = simulate(truth, [['a', 'b'], ['b', 'c'], ['c', 'd'], ['a', 'c'], ['b', 'd']], 600);
    const fit = fitElo(res, { fixed: { a: 1000 } });
    expect(fit.b! - fit.a!).toBeGreaterThan(70);
    expect(fit.b! - fit.a!).toBeLessThan(130);
    expect(fit.d! - fit.a!).toBeGreaterThan(340);
    expect(fit.d! - fit.a!).toBeLessThan(460);
  });
  it('is symmetric for an even score', () => {
    const res: Result[] = [{ a: 'x', b: 'y', score: 1 }, { a: 'x', b: 'y', score: 0 }];
    const fit = fitElo(res, { prior: { x: { mean: 1500, sd: 300 }, y: { mean: 1500, sd: 300 } } });
    expect(Math.abs(fit.x! - fit.y!)).toBeLessThan(1e-6);
  });
});
