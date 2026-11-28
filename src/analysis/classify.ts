import type { MoveFeatures } from '../bots/features';
import { isDecided, THRESHOLDS } from './quality';
import type { Phase } from './phases';

/**
 * Move classification (spec §2). All thresholds are win%-points lost by the mover
 * versus the engine's best move (see THRESHOLDS in quality.ts):
 *
 *   Best        engine's move, or loss < 1
 *   Good        loss < 5
 *   Inaccuracy  5 ≤ loss < 10
 *   Mistake     10 ≤ loss < 20
 *   Blunder     loss ≥ 20
 *   Missed win  the best move kept win% ≥ 80 but the move played dropped it below 60
 *               (replaces Mistake/Blunder)
 *   Book        still in opening theory (and not losing ≥ 5)
 *   Forced      the only legal move
 *
 * Overlays on sound moves (they *celebrate* good, unusual chess):
 *   Brilliant   sacrifices ≥ 3 points of material, loss ≤ 1, position not already decided
 *   Bold        sacrifices ≥ 1 point of material (eval holds: loss < 5)
 *   Creative    loss < 2, not the engine's 1st or 2nd choice, not book, a real choice
 *               existed (the engine's 2nd line also holds), and the move has an
 *               unusual feature (flank pawn thrust to the 4th rank or beyond, knight
 *               to the rim, king walk in the middlegame, retreat to the back rank,
 *               a quiet move when the engine's best was a winning capture,
 *               underpromotion).
 *   None of the overlays apply when the game is already decided (≥ 95% / ≤ 5%),
 *   when answering a check, or with ≤ 3 legal moves.
 *
 * Leniency: when the mover's win% is ≥ 95 or ≤ 5 both before and after, the move is
 * never labelled an error (it doesn't change the result).
 */
export type MoveClass = 'brilliant' | 'bold' | 'creative' | 'best' | 'good' | 'book' | 'forced' | 'inaccuracy' | 'mistake' | 'blunder' | 'missedWin';

export const CLASS_INFO: Record<MoveClass, { label: string; glyph: string; tone: 'great' | 'good' | 'neutral' | 'warn' | 'bad' }> = {
  brilliant: { label: 'Brilliant', glyph: '!!', tone: 'great' },
  bold: { label: 'Bold', glyph: '!', tone: 'great' },
  creative: { label: 'Creative', glyph: '!?', tone: 'great' },
  best: { label: 'Best', glyph: '', tone: 'good' },
  good: { label: 'Good', glyph: '', tone: 'good' },
  book: { label: 'Book', glyph: '', tone: 'neutral' },
  forced: { label: 'Forced', glyph: '', tone: 'neutral' },
  inaccuracy: { label: 'Inaccuracy', glyph: '?!', tone: 'warn' },
  mistake: { label: 'Mistake', glyph: '?', tone: 'bad' },
  blunder: { label: 'Blunder', glyph: '??', tone: 'bad' },
  missedWin: { label: 'Missed win', glyph: '✗', tone: 'bad' },
};

export const ERROR_CLASSES: MoveClass[] = ['inaccuracy', 'mistake', 'blunder', 'missedWin'];
export const CELEBRATED_CLASSES: MoveClass[] = ['brilliant', 'bold', 'creative'];

export interface ClassifyInput {
  loss: number;
  winBefore: number;
  winAfter: number;
  isBest: boolean;
  /** Played move equals the engine's second line. */
  isSecond: boolean;
  /** Win%-loss of the engine's second line (Infinity if there is none). */
  secondLoss: number;
  inBook: boolean;
  legalCount: number;
  f: MoveFeatures;
  phase: Phase;
  /** Best exchange gain available from any capture in the position before the move. */
  bestCaptureGain: number;
  /** The engine's best move is itself a capture winning ≥ 2 points. */
  bestIsWinningCapture: boolean;
  /** The mover was in check (responses to check are never celebrated). */
  inCheck: boolean;
}

export function unusualFeature(i: Pick<ClassifyInput, 'f' | 'phase' | 'bestIsWinningCapture'>): string | null {
  const f = i.f;
  if (f.promotion && !f.uci.endsWith('q')) return 'underpromotion';
  if (f.flankThrust && i.phase !== 'endgame') return 'flank pawn thrust';
  if (f.rim) return 'knight to the rim';
  if (f.kingWalk && i.phase !== 'endgame') return 'king walk';
  if (f.retreat && f.piece !== 'p' && (f.uci[3] === '1' || f.uci[3] === '8')) return 'retreat to the back rank';
  if (!f.capture && i.bestIsWinningCapture) return 'declined a capture';
  return null;
}

export function classify(i: ClassifyInput): MoveClass {
  if (i.legalCount === 1) return 'forced';
  const decided = isDecided(i.winBefore, i.winAfter);
  if (i.inBook && i.loss < THRESHOLDS.good) return 'book';
  if (!decided) {
    if (i.winBefore >= 80 && i.winAfter < 60) return 'missedWin';
    if (i.loss >= THRESHOLDS.mistake) return 'blunder';
    if (i.loss >= THRESHOLDS.inaccuracy) return 'mistake';
    if (i.loss >= THRESHOLDS.good) return 'inaccuracy';
  }
  // Sound move from here on. Nothing is celebrated once the game is already decided,
  // nor when answering a check or with ≤ 3 legal moves (not a free choice).
  if (i.winBefore >= 95 || i.winBefore <= 5 || i.inCheck || i.legalCount <= 3) return i.isBest || i.loss < THRESHOLDS.best ? 'best' : 'good';
  const sac = i.f.materialRisk;
  if (sac >= 3 && i.loss <= 1 && i.winBefore < 90 && i.winBefore > 10 && !i.f.trade) return 'brilliant';
  if (sac >= 1 && i.loss < THRESHOLDS.good && !i.f.trade) return 'bold';
  if (!i.isBest && !i.isSecond && !i.inBook && i.loss < 2 && i.secondLoss < THRESHOLDS.good && unusualFeature(i)) return 'creative';
  if (i.isBest || i.loss < THRESHOLDS.best) return 'best';
  return 'good';
}
