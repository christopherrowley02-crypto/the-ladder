import { Chess } from 'chess.js';
import type { Color } from './clock';
import type { GameResult, Termination } from './types';

export interface GameOver {
  result: GameResult;
  termination: Termination;
}

/** Board-state game endings (mate, stalemate, draws). Null if the game continues. */
export function detectBoardEnd(chess: Chess): GameOver | null {
  if (chess.isCheckmate()) return { result: chess.turn() === 'w' ? '0-1' : '1-0', termination: 'checkmate' };
  if (chess.isStalemate()) return { result: '1/2-1/2', termination: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { result: '1/2-1/2', termination: 'insufficient' };
  if (chess.isThreefoldRepetition()) return { result: '1/2-1/2', termination: 'repetition' };
  if (chess.isDrawByFiftyMoves()) return { result: '1/2-1/2', termination: 'fifty-move' };
  return null;
}

/**
 * Whether `color` has mating material at all. Simplified FIDE rule used by most
 * servers' flag logic: a lone king, or king + one minor piece and nothing else,
 * cannot win on time.
 */
export function hasMatingMaterial(fen: string, color: Color): boolean {
  const board = new Chess(fen).board();
  let minors = 0;
  for (const row of board)
    for (const sq of row) {
      if (!sq || sq.color !== color || sq.type === 'k') continue;
      if (sq.type === 'p' || sq.type === 'r' || sq.type === 'q') return true;
      minors++;
    }
  return minors >= 2;
}

/** Result when `flagged` runs out of time. */
export function timeoutResult(fen: string, flagged: Color): GameOver {
  const winner: Color = flagged === 'w' ? 'b' : 'w';
  if (!hasMatingMaterial(fen, winner)) return { result: '1/2-1/2', termination: 'timeout-vs-insufficient' };
  return { result: winner === 'w' ? '1-0' : '0-1', termination: 'timeout' };
}

export function resignResult(resigning: Color): GameOver {
  return { result: resigning === 'w' ? '0-1' : '1-0', termination: 'resignation' };
}

export function uciOf(m: { from: string; to: string; promotion?: string }): string {
  return m.from + m.to + (m.promotion ?? '');
}

export function uciToMove(uci: string): { from: string; to: string; promotion?: string } {
  const out: { from: string; to: string; promotion?: string } = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  if (uci.length > 4) out.promotion = uci.slice(4, 5);
  return out;
}
