import { Chess, type Move, type Square } from 'chess.js';
import { PIECE_VALUE, majorsAndMinors } from '../core/material';
import { exchangeGain, hangingMap, maxHanging } from '../core/see';

/** Descriptive features of a candidate move, used for personality bias and "human appeal". */
export interface MoveFeatures {
  uci: string;
  san: string;
  piece: string;
  capture: number; // value of captured piece (0 if none)
  check: boolean;
  promotion: boolean;
  castle: boolean;
  /** Net material after the exchange on the destination settles (negative = piece en prise). */
  exchange: number;
  /** Biggest material the opponent can win anywhere after this move. */
  leavesHanging: number;
  /** Square of that piece (null if nothing hangs). */
  hangingSquare: string | null;
  /** Material the opponent can win after this move, net of what we captured. */
  materialRisk: number;
  /** Puts ≥2 points of material at risk (sound or not is decided by the engine). */
  sacrifice: boolean;
  /** Equal-value capture/trade offer of a non-pawn piece. */
  trade: boolean;
  queenTrade: boolean;
  /** Moved piece got closer to the enemy king (Chebyshev distance). */
  towardKing: boolean;
  /** Pawn advance on the files around the enemy king. */
  pawnStorm: boolean;
  /** Pawn advance in front of own castled king. */
  weakensOwnKing: boolean;
  retreat: boolean;
  quiet: boolean;
  developing: boolean;
  centerPawn: boolean;
  flankPawn: boolean;
  /** Wing pawn advancing to its 4th rank or beyond (h4, g4, b4, a5…) — not a modest a3/h3. */
  flankThrust: boolean;
  rim: boolean;
  kingWalk: boolean;
  /** Number of enemy pieces (worth more than the mover, or undefended; king counts) attacked by the moved piece. */
  threats: number;
  /** Their squares. */
  threatened: string[];
  /** Moves the same piece that moved last time. */
  samePiece: boolean;
  earlyQueen: boolean;
  /** Rescues a piece that was hanging before the move. */
  rescues: boolean;
  /** Repeats a position seen earlier in the game. */
  repeats: boolean;
}

const files = 'abcdefgh';
const fileIdx = (sq: string) => files.indexOf(sq[0]!);
const rankIdx = (sq: string) => Number(sq[1]) - 1;
const dist = (a: string, b: string) => Math.max(Math.abs(fileIdx(a) - fileIdx(b)), Math.abs(rankIdx(a) - rankIdx(b)));

/** Enemy pieces attacked by the piece on `sq` that are worth more than it, or undefended (king included if in check). */
export function threatenedBy(chess: Chess, sq: Square, color: 'w' | 'b'): string[] {
  const them = color === 'w' ? 'b' : 'w';
  const mover = chess.get(sq);
  const mv = PIECE_VALUE[mover?.type ?? 'p'] ?? 0;
  const out: string[] = [];
  for (const row of chess.board())
    for (const p of row) {
      if (!p || p.color !== them) continue;
      if (!chess.attackers(p.square, color).includes(sq)) continue;
      if (p.type === 'k' || (PIECE_VALUE[p.type] ?? 0) > mv || !chess.isAttacked(p.square, them)) out.push(p.square);
    }
  return out;
}

export interface FeatureContext {
  /** Positions (FEN placement+turn+castling+ep) seen earlier in the game, for repetition. */
  seen?: Set<string>;
  /** Last move by the side to move (UCI), for the "same piece" habit. */
  lastOwnMove?: string;
  ply: number;
  /** Per-position cache (filled lazily; shared across candidate moves). */
  cache?: PositionCache;
}

interface PositionCache {
  fen: string;
  hangingBefore: { square: Square | null; gain: number };
  /** Our pieces the opponent could already win something from (square → gain). */
  hangingBeforeMap: Map<string, number>;
  enemyKing: string;
  myKing: string;
  mm: number;
}

function positionCache(fen: string, ctx: FeatureContext): PositionCache {
  if (ctx.cache && ctx.cache.fen === fen) return ctx.cache;
  const chess = new Chess(fen);
  const me = chess.turn();
  const them = me === 'w' ? 'b' : 'w';
  // What could the opponent win right now if it were their move?
  const parts = fen.split(' ');
  parts[1] = them;
  parts[3] = '-';
  let hangingBefore: PositionCache['hangingBefore'] = { square: null, gain: 0 };
  let hangingBeforeMap = new Map<string, number>();
  try {
    const flipped = new Chess(parts.join(' '), { skipValidation: true });
    hangingBefore = maxHanging(flipped);
    hangingBeforeMap = hangingMap(flipped);
  } catch {
    /* side-to-move flip can be illegal (in check); treat as nothing hanging */
  }
  const cache: PositionCache = {
    fen,
    hangingBefore,
    hangingBeforeMap,
    enemyKing: chess.findPiece({ type: 'k', color: them })[0]!,
    myKing: chess.findPiece({ type: 'k', color: me })[0]!,
    mm: majorsAndMinors(fen),
  };
  ctx.cache = cache;
  return cache;
}

export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

/** Compute features for one legal move in `fen`. */
export function moveFeatures(fen: string, mv: Move, ctx: FeatureContext): MoveFeatures {
  const chess = new Chess(fen);
  const me = chess.turn();
  const pc = positionCache(fen, ctx);
  const { enemyKing, myKing, hangingBefore, hangingBeforeMap, mm } = pc;

  const captured = mv.captured ? (PIECE_VALUE[mv.captured] ?? 0) : 0;
  chess.move(mv);
  const check = chess.inCheck();
  const lossOnSquare = exchangeGain(chess, mv.to);
  const hangingAfter = maxHanging(chess);
  // Material *newly* put at risk by this move (pieces already en prise don't count;
  // the moved piece counts in full at its new square).
  let newRisk = 0;
  for (const [sq, g] of hangingMap(chess)) newRisk = Math.max(newRisk, g - (sq === mv.to ? 0 : (hangingBeforeMap.get(sq) ?? 0)));
  const threatened = threatenedBy(chess, mv.to, me);
  const exchange = captured + (mv.promotion ? (PIECE_VALUE[mv.promotion] ?? 0) - 1 : 0) - lossOnSquare;
  const threats = threatened.length;
  const repeats = !!ctx.seen?.has(positionKey(chess.fen()));
  chess.undo();

  const pv = PIECE_VALUE[mv.piece] ?? 0;
  const forward = me === 'w' ? rankIdx(mv.to) - rankIdx(mv.from) : rankIdx(mv.from) - rankIdx(mv.to);
  const isPawn = mv.piece === 'p';
  const castle = mv.isKingsideCastle() || mv.isQueensideCastle();
  const nearEnemyKingFile = Math.abs(fileIdx(mv.to) - fileIdx(enemyKing)) <= 1;
  const nearOwnKingFile = Math.abs(fileIdx(mv.from) - fileIdx(myKing)) <= 1;
  const ownBackRank = me === 'w' ? '1' : '8';
  const opening = ctx.ply < 20;
  const promoGain = mv.promotion ? (PIECE_VALUE[mv.promotion] ?? 0) - 1 : 0;
  // Material put at risk by this move, net of what we just took. Conservative: it must
  // be newly exposed (per square) AND raise the total the opponent could win, so
  // rescuing a rook at the cost of a pawn is not a "sacrifice".
  const materialRisk = Math.max(0, Math.min(newRisk, hangingAfter.gain - hangingBefore.gain) - captured - promoGain);

  return {
    uci: mv.lan,
    san: mv.san,
    piece: mv.piece,
    capture: captured,
    check,
    promotion: !!mv.promotion,
    castle,
    exchange,
    leavesHanging: hangingAfter.gain,
    hangingSquare: hangingAfter.square,
    materialRisk,
    sacrifice: materialRisk >= 2 && !castle,
    trade: !!mv.captured && mv.piece !== 'p' && Math.abs(captured - pv) <= 0 && lossOnSquare > 0,
    queenTrade: mv.captured === 'q' && mv.piece === 'q',
    towardKing: !isPawn && mv.piece !== 'k' && dist(mv.to, enemyKing) < dist(mv.from, enemyKing) && dist(mv.to, enemyKing) <= 3,
    pawnStorm: isPawn && forward > 0 && nearEnemyKingFile && Math.abs(fileIdx(enemyKing) - 4) >= 2,
    weakensOwnKing: isPawn && forward > 0 && nearOwnKingFile && Math.abs(fileIdx(myKing) - 4) >= 2 && mm > 6,
    retreat: !isPawn && mv.piece !== 'k' && forward < 0,
    quiet: !mv.captured && !check && !mv.promotion,
    developing: (mv.piece === 'n' || mv.piece === 'b') && mv.from[1] === ownBackRank && opening,
    centerPawn: isPawn && (mv.from[0] === 'd' || mv.from[0] === 'e') && forward > 0,
    flankPawn: isPawn && 'abgh'.includes(mv.from[0]!) && forward > 0 && mm > 6,
    flankThrust: isPawn && 'abgh'.includes(mv.from[0]!) && forward > 0 && mm > 6 && (me === 'w' ? rankIdx(mv.to) >= 3 : rankIdx(mv.to) <= 4),
    rim: mv.piece === 'n' && (mv.to[0] === 'a' || mv.to[0] === 'h'),
    kingWalk: mv.piece === 'k' && !castle && mm > 6,
    threats,
    threatened,
    samePiece: !!ctx.lastOwnMove && ctx.lastOwnMove.slice(2, 4) === mv.from,
    earlyQueen: mv.piece === 'q' && ctx.ply < 12,
    rescues: hangingBefore.gain >= 2 && hangingBefore.square === mv.from && lossOnSquare < hangingBefore.gain,
    repeats,
  };
}

/** Features for all legal moves. */
export function allMoveFeatures(fen: string, ctx: FeatureContext): MoveFeatures[] {
  const chess = new Chess(fen);
  return chess.moves({ verbose: true }).map((m) => moveFeatures(fen, m, ctx));
}

/** Cheap "how it looks" features (no exchange analysis) for picking tempting moves. */
export interface LightFeatures {
  move: Move;
  capture: number;
  check: boolean;
  developing: boolean;
  centerPawn: boolean;
  flankPawn: boolean;
  piece: string;
  retreat: boolean;
  samePiece: boolean;
  castle: boolean;
  kingWalk: boolean;
  threats: number;
  sacrifice: boolean;
}

export function lightFeatures(fen: string, ctx: FeatureContext): LightFeatures[] {
  const chess = new Chess(fen);
  const me = chess.turn();
  const mm = positionCache(fen, ctx).mm;
  const back = me === 'w' ? '1' : '8';
  return chess.moves({ verbose: true }).map((mv) => {
    const forward = me === 'w' ? rankIdx(mv.to) - rankIdx(mv.from) : rankIdx(mv.from) - rankIdx(mv.to);
    const castle = mv.isKingsideCastle() || mv.isQueensideCastle();
    return {
      move: mv,
      capture: mv.captured ? (PIECE_VALUE[mv.captured] ?? 0) : 0,
      check: mv.san.includes('+') || mv.san.includes('#'),
      developing: (mv.piece === 'n' || mv.piece === 'b') && mv.from[1] === back && ctx.ply < 20,
      centerPawn: mv.piece === 'p' && (mv.from[0] === 'd' || mv.from[0] === 'e') && forward > 0,
      flankPawn: mv.piece === 'p' && 'abgh'.includes(mv.from[0]!) && forward > 0 && mm > 6,
      piece: mv.piece,
      retreat: mv.piece !== 'p' && mv.piece !== 'k' && forward < 0,
      samePiece: !!ctx.lastOwnMove && ctx.lastOwnMove.slice(2, 4) === mv.from,
      castle,
      kingWalk: mv.piece === 'k' && !castle && mm > 6,
      threats: 0,
      sacrifice: false,
    };
  });
}
