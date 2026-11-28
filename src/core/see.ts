import { Chess, type Square } from 'chess.js';
import { PIECE_VALUE } from './material';

/**
 * Static exchange evaluation by *legal simulation*: both sides capture on `square`
 * with their least valuable legal capturer and may stop at any time. Using real legal
 * moves handles pins and x-rays. Returns the material the side to move can win by
 * initiating captures on `square` (≥ 0). Mutates and restores `chess`.
 */
export function exchangeGain(chess: Chess, square: Square): number {
  const target = chess.get(square);
  if (!target || target.color === chess.turn()) return 0;
  // Candidate capturers via attack maps (cheap), cheapest first; legality checked per piece.
  const from = chess
    .attackers(square, chess.turn())
    .map((sq) => ({ sq, v: PIECE_VALUE[chess.get(sq)?.type ?? 'p'] ?? 0 }))
    .sort((a, b) => a.v - b.v);
  let m: ReturnType<Chess['moves']>[number] | undefined;
  for (const f of from) {
    const legal = (chess.moves({ square: f.sq, verbose: true }) as Array<{ to: string; promotion?: string; captured?: string; piece: string }>).filter(
      (x) => x.to === square,
    );
    if (legal.length) {
      m = (legal.find((x) => x.promotion === 'q') ?? legal[0]) as never;
      break;
    }
  }
  if (!m) return 0;
  const captured = PIECE_VALUE[target.type] ?? 0;
  const promoGain = m.promotion ? (PIECE_VALUE[m.promotion] ?? 0) - 1 : 0;
  chess.move(m);
  const reply = exchangeGain(chess, square);
  chess.undo();
  return Math.max(0, captured + promoGain - reply);
}

/** Net material change for the mover of `uci` once the exchange on the destination settles. */
export function moveExchangeValue(chess: Chess, uci: string): number {
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const promo = uci[4];
  const captured = chess.get(to);
  const mover = chess.get(from);
  if (!mover) return 0;
  let gain = captured ? (PIECE_VALUE[captured.type] ?? 0) : 0;
  // en passant
  if (!captured && mover.type === 'p' && from[0] !== to[0]) gain = 1;
  if (promo) gain += (PIECE_VALUE[promo] ?? 0) - 1;
  chess.move({ from, to, promotion: promo });
  const loss = exchangeGain(chess, to);
  chess.undo();
  return gain - loss;
}

/**
 * Largest exchange gain the side to move has against any enemy piece (i.e. the
 * biggest thing currently "hanging" for the opponent). Mutates and restores `chess`.
 */
export function maxHanging(chess: Chess): { square: Square | null; gain: number } {
  const me = chess.turn();
  const victim = me === 'w' ? 'b' : 'w';
  let best: { square: Square | null; gain: number } = { square: null, gain: 0 };
  const board = chess.board();
  for (const row of board)
    for (const p of row) {
      if (!p || p.color !== victim || p.type === 'k') continue;
      // Can't gain more than the piece is worth: skip if it can't beat the current best.
      if ((PIECE_VALUE[p.type] ?? 0) <= best.gain) continue;
      if (!chess.isAttacked(p.square, me)) continue;
      const g = exchangeGain(chess, p.square);
      if (g > best.gain) best = { square: p.square, gain: g };
    }
  return best;
}

/** Exchange gain available to the side to move against every enemy piece (square → gain > 0). */
export function hangingMap(chess: Chess): Map<string, number> {
  const me = chess.turn();
  const victim = me === 'w' ? 'b' : 'w';
  const out = new Map<string, number>();
  for (const row of chess.board())
    for (const p of row) {
      if (!p || p.color !== victim || p.type === 'k') continue;
      if (!chess.isAttacked(p.square, me)) continue;
      const g = exchangeGain(chess, p.square);
      if (g > 0) out.set(p.square, g);
    }
  return out;
}
