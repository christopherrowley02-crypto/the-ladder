import { Chess, type Square } from 'chess.js';
import { PIECE_VALUE } from '../../core/material';
import { exchangeGain } from '../../core/see';

export const PIECE_NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export interface ForkInfo {
  piece: string;
  square: string;
  /** Squares of the forked targets. */
  targets: string[];
  /** Descriptions like "king", "rook on a8". */
  names: string[];
}

/**
 * Is `uci` (played from `fen`) a fork? The moved piece must, after the move, attack at
 * least two worthwhile targets — the king, pieces worth more than it, or undefended
 * pieces worth ≥ 3 — and must itself be safe (not losable on its square).
 */
export function forkOf(fen: string, uci: string): ForkInfo | null {
  const c = new Chess(fen);
  let mv;
  try {
    mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return null;
  }
  const me = mv.color;
  const them = me === 'w' ? 'b' : 'w';
  const to = mv.to as Square;
  const piece = c.get(to);
  if (!piece) return null;
  if (exchangeGain(c, to) > 0) return null; // the forking piece can just be taken
  const myVal = PIECE_VALUE[piece.type] ?? 0;
  const targets: string[] = [];
  const names: string[] = [];
  for (const row of c.board())
    for (const p of row) {
      if (!p || p.color !== them) continue;
      if (!c.attackers(p.square, me).includes(to)) continue;
      const v = PIECE_VALUE[p.type] ?? 0;
      const undefended = !c.isAttacked(p.square, them);
      if (p.type === 'k' || v > myVal || (undefended && v >= 3)) {
        targets.push(p.square);
        names.push(p.type === 'k' ? 'king' : `${PIECE_NAME[p.type]} on ${p.square}`);
      }
    }
  if (targets.length < 2) return null;
  return { piece: piece.type, square: to, targets, names };
}

/** Material balance change for `pov` after playing `ucis` from `fen`. */
export function materialAfterLine(fen: string, ucis: string[], pov: 'w' | 'b'): number {
  const c = new Chess(fen);
  const bal = () => {
    let s = 0;
    for (const row of c.board()) for (const p of row) if (p) s += (p.color === pov ? 1 : -1) * (PIECE_VALUE[p.type] ?? 0);
    return s;
  };
  const start = bal();
  for (const u of ucis) {
    try {
      c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    } catch {
      break;
    }
  }
  return bal() - start;
}

export function listNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export const moveLabel = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '...'} ${san}`;
