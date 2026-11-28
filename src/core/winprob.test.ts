import { describe, expect, it } from 'vitest';
import { gameAccuracy, moveAccuracy, winPercent, winPercentLoss } from './winprob';

describe('winPercent', () => {
  it('is 50% at 0 and symmetric', () => {
    expect(winPercent(0)).toBe(50);
    expect(winPercent(250) + winPercent(-250)).toBeCloseTo(100, 10);
  });
  it('matches the Lichess curve at known points', () => {
    // 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)
    expect(winPercent(100)).toBeCloseTo(59.1, 1);
    expect(winPercent(300)).toBeCloseTo(75.15, 1);
    expect(winPercent(-500)).toBeCloseTo(13.7, 1);
  });
  it('clamps at ±1000 cp', () => {
    expect(winPercent(5000)).toBe(winPercent(1000));
    expect(winPercent(1000)).toBeCloseTo(97.55, 1);
  });
  it('is monotonic', () => {
    for (let cp = -1200; cp < 1200; cp += 37) expect(winPercent(cp + 1)).toBeGreaterThanOrEqual(winPercent(cp));
  });
});

describe('moveAccuracy', () => {
  it('is 100 for no loss and decays with loss', () => {
    expect(moveAccuracy(0)).toBe(100);
    expect(moveAccuracy(-3)).toBe(100);
    expect(moveAccuracy(5)).toBeCloseTo(103.1668 * Math.exp(-0.04354 * 5) - 3.1669, 8);
    expect(moveAccuracy(10)).toBeLessThan(moveAccuracy(5));
  });
  it('clamps to [0, 100]', () => {
    expect(moveAccuracy(0.001)).toBeLessThanOrEqual(100);
    expect(moveAccuracy(100)).toBe(0);
  });
});

describe('winPercentLoss', () => {
  it('never negative', () => {
    expect(winPercentLoss(40, 55)).toBe(0);
    expect(winPercentLoss(60, 45)).toBe(15);
  });
});

describe('gameAccuracy', () => {
  it('is ~100 for both sides when nothing changes', () => {
    const acc = gameAccuracy(new Array(41).fill(52));
    expect(acc.w).toBeCloseTo(100, 6);
    expect(acc.b).toBeCloseTo(100, 6);
  });
  it('punishes the side that blunders', () => {
    // White blunders on move 10 (ply index 18): 55% -> 15%.
    const wp = new Array(41).fill(55).map((v, i) => (i >= 19 ? 15 : v));
    const acc = gameAccuracy(wp);
    expect(acc.w!).toBeLessThan(90);
    expect(acc.b!).toBeGreaterThan(99);
  });
  it('assigns moves correctly when Black moves first', () => {
    const wp = [50, 50, 10, 10]; // ply0 Black, ply1 White blunders, ply2 Black
    const acc = gameAccuracy(wp, 'b');
    expect(acc.w!).toBeLessThan(50);
    expect(acc.b!).toBeCloseTo(100, 6);
  });
});
