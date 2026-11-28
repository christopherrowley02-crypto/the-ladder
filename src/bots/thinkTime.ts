import { gaussian, type Rng } from '../core/rng';
import type { TimeControl } from '../core/timeControl';

export type Complexity = 'book' | 'forced' | 'obvious' | number;

/**
 * Human-like think time (ms): a per-move budget from the clock, scaled by how hard
 * the position looks, with log-normal noise. Fast when obvious, slower when complex,
 * faster when low on time. Never more than 25 % of the remaining clock.
 */
export function thinkTimeMs(opts: { tc: TimeControl; clockMs: number | null; incMs: number; ply: number; complexity: Complexity; rng: Rng }): number {
  const { tc, clockMs, incMs, ply, complexity, rng } = opts;
  let budget: number;
  if (clockMs === null || tc.base === 0) budget = 2600;
  else {
    // ~45 moves' worth at the start: 3+0 → ~4 s/move, 1+0 → ~1.3 s, 10+0 → ~13 s (before complexity).
    const movesLeft = Math.max(20, 45 - ply / 3);
    budget = clockMs / movesLeft + incMs * 0.8;
  }
  let factor: number;
  if (complexity === 'book') factor = 0.22;
  else if (complexity === 'forced') factor = 0.12;
  else if (complexity === 'obvious') factor = 0.35;
  else factor = Math.max(0.3, Math.min(2.6, complexity));
  if (ply < 6 && typeof complexity === 'number') factor *= 0.6;
  const noise = Math.min(2.2, Math.max(0.4, Math.exp(0.4 * gaussian(rng))));
  let t = budget * factor * noise;
  if (clockMs !== null && tc.base > 0) {
    if (clockMs < 10_000) t = Math.min(t, 600 + rng.next() * 500);
    else if (clockMs < tc.base * 1000 * 0.15) t *= 0.6;
    t = Math.min(t, clockMs * 0.25);
  } else t = Math.min(t, 9000);
  return Math.max(250, Math.round(t));
}
