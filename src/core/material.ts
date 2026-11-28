import { Chess } from 'chess.js';

export const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Material points per side from a FEN. */
export function materialCount(fen: string): { w: number; b: number } {
  const placement = fen.split(' ')[0] ?? '';
  const out = { w: 0, b: 0 };
  for (const ch of placement) {
    const lower = ch.toLowerCase();
    const v = PIECE_VALUE[lower];
    if (v === undefined) continue;
    if (ch === lower) out.b += v;
    else out.w += v;
  }
  return out;
}

/** Material advantage per side (only the side ahead has a positive number). */
export function materialDiff(fen: string): { w: number; b: number } {
  const m = materialCount(fen);
  const d = m.w - m.b;
  return { w: Math.max(0, d), b: Math.max(0, -d) };
}

/** Number of queens + rooks + minor pieces on the board (both sides). */
export function majorsAndMinors(fen: string): number {
  const placement = fen.split(' ')[0] ?? '';
  let n = 0;
  for (const ch of placement) if ('qrbnQRBN'.includes(ch)) n++;
  return n;
}

/** Non-pawn material points per side. */
export function pieceMaterial(fen: string): { w: number; b: number } {
  const placement = fen.split(' ')[0] ?? '';
  const out = { w: 0, b: 0 };
  for (const ch of placement) {
    const lower = ch.toLowerCase();
    if (lower === 'p' || lower === 'k') continue;
    const v = PIECE_VALUE[lower];
    if (v === undefined) continue;
    if (ch === lower) out.b += v;
    else out.w += v;
  }
  return out;
}

export function sideToMove(fen: string): 'w' | 'b' {
  return (fen.split(' ')[1] as 'w' | 'b') ?? 'w';
}

export function newChess(fen: string): Chess {
  return new Chess(fen);
}
