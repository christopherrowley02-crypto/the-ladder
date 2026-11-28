import type { MoveRecord } from '../game/types';
import type { Phase } from './phases';

export interface TimedMove {
  ply: number;
  san: string;
  spentMs: number;
  loss: number;
  clockMs: number | null;
}

export interface TimeReport {
  avgMs: number;
  medianMs: number;
  totalMs: number;
  /** Moves where you spent a lot of time. */
  longThinks: TimedMove[];
  /** Critical moves you played quickly (big swing available or lost). */
  rushed: TimedMove[];
  /** Your clock when the endgame began (null if no endgame / untimed). */
  endgameClockMs: number | null;
  lowTime: { moves: number; errors: number };
  normalTime: { moves: number; errors: number };
  fast: { moves: number; errors: number };
  slow: { moves: number; errors: number };
  /** Plies (yours) played under time pressure. */
  timeTroubleMoves: number;
  /** Phase → average ms per move. */
  phaseAvgMs: Partial<Record<Phase, number>>;
  notes: string[];
}

export interface TimeInput {
  moves: MoveRecord[];
  userColor: 'w' | 'b';
  baseMs: number;
  losses: number[];
  /** Win%-gap between the engine's best and second-best move per ply (how critical it was). */
  criticality: number[];
  phases: Phase[];
}

const ERR = 10; // mistakes and worse count as "errors" for time correlation

export function lowTimeThreshold(baseMs: number): number {
  return Math.max(20_000, baseMs * 0.1);
}

/** Time-usage analysis for the user's moves (timed games only). */
export function timeReport(t: TimeInput): TimeReport | null {
  if (t.baseMs <= 0) return null;
  const mine = t.moves.map((m, ply) => ({ m, ply })).filter((x) => x.m.color === t.userColor && x.ply >= 2);
  if (mine.length < 5) return null;
  const spent = mine.map((x) => x.m.timeSpentMs);
  const sorted = [...spent].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)]!;
  const total = spent.reduce((a, b) => a + b, 0);
  const tm = (x: { m: MoveRecord; ply: number }): TimedMove => ({ ply: x.ply, san: x.m.san, spentMs: x.m.timeSpentMs, loss: t.losses[x.ply] ?? 0, clockMs: x.m.clockAfterMs });
  const low = lowTimeThreshold(t.baseMs);
  const lowTime = { moves: 0, errors: 0 };
  const normalTime = { moves: 0, errors: 0 };
  const fast = { moves: 0, errors: 0 };
  const slow = { moves: 0, errors: 0 };
  let trouble = 0;
  const phaseSum: Partial<Record<Phase, { s: number; n: number }>> = {};
  for (const x of mine) {
    const before = (x.m.clockAfterMs ?? 0) + x.m.timeSpentMs; // clock when the move started (approx., ignores increment)
    const err = (t.losses[x.ply] ?? 0) >= ERR ? 1 : 0;
    const bucket = before < low ? lowTime : normalTime;
    bucket.moves++;
    bucket.errors += err;
    if (before < low) trouble++;
    if (x.m.timeSpentMs < median * 0.5) {
      fast.moves++;
      fast.errors += err;
    } else if (x.m.timeSpentMs > median * 1.5) {
      slow.moves++;
      slow.errors += err;
    }
    const p = t.phases[x.ply] ?? 'middlegame';
    const e = (phaseSum[p] ??= { s: 0, n: 0 });
    e.s += x.m.timeSpentMs;
    e.n++;
  }
  const longThinks = mine
    .filter((x) => x.m.timeSpentMs >= Math.max(3 * median, t.baseMs * 0.08))
    .map(tm)
    .sort((a, b) => b.spentMs - a.spentMs)
    .slice(0, 5);
  const rushed = mine
    .filter((x) => x.m.timeSpentMs < median * 0.5 && ((t.losses[x.ply] ?? 0) >= ERR || (t.criticality[x.ply] ?? 0) >= 15))
    .map(tm)
    .slice(0, 5);
  const firstEnd = mine.find((x) => t.phases[x.ply] === 'endgame');
  const phaseAvgMs: TimeReport['phaseAvgMs'] = {};
  for (const [k, v] of Object.entries(phaseSum)) phaseAvgMs[k as Phase] = v.s / v.n;

  const notes: string[] = [];
  const rate = (b: { moves: number; errors: number }) => (b.moves ? b.errors / b.moves : 0);
  if (lowTime.moves >= 3 && rate(lowTime) > rate(normalTime) + 0.1)
    notes.push(`Your mistakes clustered when you were low on time: ${lowTime.errors} of ${lowTime.moves} moves under ${Math.round(low / 1000)} s were mistakes, versus ${normalTime.errors} of ${normalTime.moves} otherwise.`);
  if (fast.moves >= 4 && rate(fast) > rate(slow) + 0.1) notes.push(`Quick moves cost you: ${fast.errors} of your ${fast.moves} fastest moves were mistakes.`);
  if (rushed.length) notes.push(`You played ${rushed.length} critical move${rushed.length > 1 ? 's' : ''} quickly — e.g. move ${Math.floor(rushed[0]!.ply / 2) + 1} (${rushed[0]!.san}) in ${(rushed[0]!.spentMs / 1000).toFixed(1)} s.`);
  if (trouble === 0 && mine.length >= 15) notes.push('You never got into serious time trouble. Good clock management.');
  if (firstEnd?.m.clockAfterMs != null && firstEnd.m.clockAfterMs < t.baseMs * 0.15) notes.push('You reached the endgame with little time left — consider spending less in the opening.');
  const openingAvg = phaseAvgMs.opening;
  if (openingAvg !== undefined && openingAvg > median * 2 && openingAvg > 8000) notes.push('You spent a lot of time in the opening; a few prepared lines would save clock for later.');

  return {
    avgMs: total / mine.length,
    medianMs: median,
    totalMs: total,
    longThinks,
    rushed,
    endgameClockMs: firstEnd ? firstEnd.m.clockAfterMs : null,
    lowTime,
    normalTime,
    fast,
    slow,
    timeTroubleMoves: trouble,
    phaseAvgMs,
    notes,
  };
}
