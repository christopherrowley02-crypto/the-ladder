import { majorsAndMinors } from '../core/material';

export type Phase = 'opening' | 'middlegame' | 'endgame';

/**
 * Phase boundaries (documented in README "Analysis"):
 * - Endgame: total queens + rooks + minor pieces (both sides) ≤ 6.
 * - Opening: the first 10 moves (20 plies), extended up to move 15 while the game is
 *   still in known theory; it ends early once queens + rooks + minors ≤ 10 (heavy trades).
 * - Middlegame: everything else.
 * Phases are monotonic: opening → middlegame → endgame.
 *
 * @param fensBefore position before each move (index = ply from game start)
 * @param lastBookPly last ply index whose resulting position is still in theory (-1 if none)
 * @param plyOffset absolute ply of fensBefore[0] (non-zero for games from a custom FEN)
 */
export function computePhases(fensBefore: string[], lastBookPly = -1, plyOffset = 0): Phase[] {
  const out: Phase[] = [];
  let phase: Phase = 'opening';
  for (let i = 0; i < fensBefore.length; i++) {
    const ply = i + plyOffset;
    const mm = majorsAndMinors(fensBefore[i]!);
    if (phase !== 'endgame' && mm <= 6) phase = 'endgame';
    else if (phase === 'opening') {
      const inTheoryWindow = ply < 30 && i <= lastBookPly + 1;
      if (mm <= 10 || (ply >= 20 && !inTheoryWindow)) phase = 'middlegame';
    }
    out.push(phase);
  }
  return out;
}
