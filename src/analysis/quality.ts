import { gameAccuracy, moveAccuracy } from '../core/winprob';
import type { MoveEval } from './engineEval';
import type { Phase } from './phases';

/** Win%-loss thresholds (mover POV). See README "Move classification". */
export const THRESHOLDS = { best: 1, good: 5, inaccuracy: 10, mistake: 20 } as const;

/** Both before and after in the "already decided" zone → small swings don't count as errors. */
export function isDecided(winBefore: number, winAfter: number): boolean {
  return (winBefore >= 95 && winAfter >= 95) || (winBefore <= 5 && winAfter <= 5);
}

export type ErrorKind = 'inaccuracy' | 'mistake' | 'blunder' | null;

export function errorKind(m: Pick<MoveEval, 'loss' | 'winBefore' | 'winAfter'>): ErrorKind {
  if (isDecided(m.winBefore, m.winAfter)) return null;
  if (m.loss >= THRESHOLDS.mistake) return 'blunder';
  if (m.loss >= THRESHOLDS.inaccuracy) return 'mistake';
  if (m.loss >= THRESHOLDS.good) return 'inaccuracy';
  return null;
}

export interface SideQuality {
  /** Number of moves by this side. */
  n: number;
  accuracy: number;
  /** Mean win%-loss per move. */
  meanLoss: number;
  inaccuracyRate: number;
  mistakeRate: number;
  blunderRate: number;
  /**
   * Mean move accuracy over *contested* moves only (mover's win% between 10 and 90
   * before the move). Moves in already-decided positions inflate accuracy, so this is
   * the better skill signal (measured on the human sample; see CALIBRATION.md).
   */
  contestedAccuracy: number | null;
  contestedN: number;
  phaseAccuracy: Partial<Record<Phase, { acc: number; n: number }>>;
}

/** Minimum contested moves for a game to carry a quality signal. */
export const MIN_CONTESTED = 8;

/** Minimal per-move data needed for quality features (MoveEval or calibration's compact form). */
export type PlyQuality = Pick<MoveEval, 'ply' | 'color' | 'loss' | 'winBefore' | 'winAfter'>;

/** White-POV win% per position reconstructed from per-move records. */
export function whiteWinFromMoves(moves: PlyQuality[]): number[] {
  const out = moves.map((m) => (m.color === 'w' ? m.winBefore : 100 - m.winBefore));
  const last = moves[moves.length - 1];
  if (last) out.push(last.color === 'w' ? last.winAfter : 100 - last.winAfter);
  return out;
}

/**
 * Quality metrics for one side. Used identically by the app and by calibration, so the
 * user's numbers are on the same footing as the human sample and the bots.
 */
export function sideQuality(moves: PlyQuality[], color: 'w' | 'b', phases: Phase[] = []): SideQuality | null {
  const mine = moves.filter((m) => m.color === color);
  if (!mine.length) return null;
  const firstMover = moves[0]!.color;
  const acc = gameAccuracy(whiteWinFromMoves(moves), firstMover)[color] ?? 0;
  let inacc = 0;
  let mist = 0;
  let blun = 0;
  const ph: Partial<Record<Phase, { sum: number; n: number }>> = {};
  for (const m of mine) {
    const k = errorKind(m);
    if (k === 'inaccuracy') inacc++;
    else if (k === 'mistake') mist++;
    else if (k === 'blunder') blun++;
    const p = phases[m.ply] ?? 'middlegame';
    const e = (ph[p] ??= { sum: 0, n: 0 });
    e.sum += moveAccuracy(m.loss);
    e.n++;
  }
  const contested = mine.filter((m) => m.winBefore >= 10 && m.winBefore <= 90);
  const phaseAccuracy: SideQuality['phaseAccuracy'] = {};
  for (const [k, v] of Object.entries(ph)) phaseAccuracy[k as Phase] = { acc: v.sum / v.n, n: v.n };
  return {
    n: mine.length,
    accuracy: acc,
    meanLoss: mine.reduce((s, m) => s + m.loss, 0) / mine.length,
    inaccuracyRate: inacc / mine.length,
    mistakeRate: mist / mine.length,
    blunderRate: blun / mine.length,
    contestedAccuracy: contested.length >= MIN_CONTESTED ? contested.reduce((s, m) => s + moveAccuracy(m.loss), 0) / contested.length : null,
    contestedN: contested.length,
    phaseAccuracy,
  };
}
