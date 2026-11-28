/**
 * Win-probability and accuracy math (spec §2).
 *
 * - win% from centipawns: Lichess formula, cp clamped to ±1000 (Lichess does the same;
 *   mate scores therefore map to ~97.5%).
 * - move accuracy: 103.1668 * exp(-0.04354 * winPercentLoss) - 3.1669, clamped 0–100
 *   (spec formula; Lichess additionally adds a +1 "uncertainty bonus", which we omit).
 * - game accuracy: Lichess algorithm — the mean of a volatility-weighted mean and the
 *   harmonic mean of the move accuracies.
 */

export const CP_CLAMP = 1000;
const K = 0.00368208;

export function winPercent(cp: number): number {
  const c = Math.max(-CP_CLAMP, Math.min(CP_CLAMP, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-K * c)) - 1);
}

/** Win% loss for the mover between their win% before and after a move (never negative). */
export function winPercentLoss(beforeMover: number, afterMover: number): number {
  return Math.max(0, beforeMover - afterMover);
}

export function moveAccuracy(loss: number): number {
  if (loss <= 0) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

function stdDev(xs: number[]): number {
  const n = xs.length;
  if (n === 0) return 0;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
}

export interface GameAccuracy {
  w: number | null;
  b: number | null;
}

/**
 * Lichess game accuracy.
 * @param whiteWinPercents win% from White's POV for every position, starting with the
 *   position before the first move (length = moves + 1).
 * @param firstMover colour that made the first move.
 */
export function gameAccuracy(whiteWinPercents: number[], firstMover: 'w' | 'b' = 'w'): GameAccuracy {
  const n = whiteWinPercents.length - 1;
  if (n < 1) return { w: null, b: null };
  const windowSize = Math.max(2, Math.min(8, Math.floor(n / 10)));
  const windows: number[][] = [];
  const pad = Math.min(windowSize, whiteWinPercents.length) - 2;
  for (let i = 0; i < pad; i++) windows.push(whiteWinPercents.slice(0, windowSize));
  for (let i = 0; i + windowSize <= whiteWinPercents.length; i++) windows.push(whiteWinPercents.slice(i, i + windowSize));
  const weights = windows.map((w) => Math.max(0.5, Math.min(12, stdDev(w))));

  const acc: Record<'w' | 'b', Array<{ a: number; w: number }>> = { w: [], b: [] };
  for (let i = 0; i < n; i++) {
    const color: 'w' | 'b' = (i % 2 === 0) === (firstMover === 'w') ? 'w' : 'b';
    const prev = whiteWinPercents[i]!;
    const next = whiteWinPercents[i + 1]!;
    const loss = color === 'w' ? prev - next : next - prev;
    acc[color].push({ a: moveAccuracy(loss), w: weights[i] ?? 0.5 });
  }
  const side = (xs: Array<{ a: number; w: number }>): number | null => {
    if (!xs.length) return null;
    const wsum = xs.reduce((s, x) => s + x.w, 0);
    const weighted = xs.reduce((s, x) => s + x.a * x.w, 0) / wsum;
    const harmonic = xs.length / xs.reduce((s, x) => s + 1 / Math.max(1, x.a), 0);
    return (weighted + harmonic) / 2;
  };
  return { w: side(acc.w), b: side(acc.b) };
}
