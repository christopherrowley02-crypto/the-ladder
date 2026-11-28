import { describe, expect, it } from 'vitest';
import { sideQuality, MIN_CONTESTED, type PlyQuality } from './quality';

const ply = (i: number, color: 'w' | 'b', winBefore: number, loss: number): PlyQuality => ({ ply: i, color, winBefore, winAfter: winBefore - loss, loss });

describe('contested accuracy', () => {
  it('ignores moves made in already-decided positions', () => {
    const moves: PlyQuality[] = [];
    // 10 contested white moves with a 10-point loss each, then 20 moves while totally winning.
    for (let i = 0; i < 10; i++) moves.push(ply(2 * i, 'w', 55, 10), ply(2 * i + 1, 'b', 55, 0));
    for (let i = 10; i < 30; i++) moves.push(ply(2 * i, 'w', 99, 0), ply(2 * i + 1, 'b', 1, 0));
    const q = sideQuality(moves, 'w')!;
    expect(q.contestedN).toBe(10);
    expect(q.contestedAccuracy!).toBeLessThan(q.accuracy);
    expect(q.contestedAccuracy!).toBeCloseTo(103.1668 * Math.exp(-0.04354 * 10) - 3.1669, 6);
  });
  it('is null when too few contested moves', () => {
    const moves: PlyQuality[] = [];
    for (let i = 0; i < MIN_CONTESTED - 1; i++) moves.push(ply(2 * i, 'w', 50, 0), ply(2 * i + 1, 'b', 50, 0));
    for (let i = 10; i < 30; i++) moves.push(ply(2 * i, 'w', 99, 0), ply(2 * i + 1, 'b', 1, 0));
    expect(sideQuality(moves, 'w')!.contestedAccuracy).toBeNull();
  });
});
