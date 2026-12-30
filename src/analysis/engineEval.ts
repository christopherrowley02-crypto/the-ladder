import { Chess } from 'chess.js';
import type { EngineClient } from '../engine/EngineClient';
import { scoreToCp, type Score } from '../engine/uci';
import { winPercent } from '../core/winprob';
import type { AnalysisPreset } from './types';

/**
 * Canonical analysis budget. Stats are only comparable if every game is analysed
 * the same way, so the profile/rating only ever use the STANDARD pass (PLAN R6).
 * Nodes (not depth or time) make cost predictable and results reproducible.
 */
export const ANALYSIS_BUDGET: Record<AnalysisPreset, { nodes: number; multipv: number }> = {
  fast: { nodes: 40_000, multipv: 2 },
  standard: { nodes: 150_000, multipv: 2 },
  deep: { nodes: 1_000_000, multipv: 3 },
};

export interface EvalLine {
  /** First move of the line (UCI). */
  uci: string;
  /** Score from the side to move's POV, in centipawns (mates mapped by scoreToCp). */
  cp: number;
  /** Mate in N for side to move (negative = getting mated), if a mate score. */
  mate?: number;
  /** Principal variation (UCI), truncated. */
  pv: string[];
}

export interface PositionEval {
  /** Lines best-first; empty for terminal positions. */
  lines: EvalLine[];
  terminal?: 'checkmate' | 'draw';
  depth: number;
}

function toLine(score: Score, pv: string[]): EvalLine {
  const l: EvalLine = { uci: pv[0] ?? '', cp: scoreToCp(score), pv: pv.slice(0, 10) };
  if (score.type === 'mate') l.mate = score.value;
  return l;
}

/** Score of a position for the side to move. */
export function positionCp(p: PositionEval): number {
  if (p.terminal === 'checkmate') return -10000;
  if (p.terminal === 'draw') return 0;
  return p.lines[0]?.cp ?? 0;
}

/**
 * Evaluate every position of a game (before each move, plus the final position).
 * Positions are sent with the move history so the engine knows about repetitions.
 */
export async function evaluateGame(
  engine: EngineClient,
  startFen: string,
  uciMoves: string[],
  budget: { nodes: number; multipv: number },
  onProgress?: (done: number, total: number, latest: PositionEval) => void,
  signal?: { aborted: boolean },
  /** Awaited before every search (see pace.ts). */
  pace?: () => Promise<void>,
): Promise<PositionEval[]> {
  await engine.newGame();
  const chess = new Chess(startFen);
  const out: PositionEval[] = [];
  const total = uciMoves.length + 1;
  for (let i = 0; i <= uciMoves.length; i++) {
    if (signal?.aborted) throw new Error('aborted');
    if (chess.isCheckmate()) out.push({ lines: [], terminal: 'checkmate', depth: 0 });
    else if (chess.isStalemate() || chess.isInsufficientMaterial() || chess.isThreefoldRepetition() || chess.isDrawByFiftyMoves())
      out.push({ lines: [], terminal: 'draw', depth: 0 });
    else {
      await pace?.();
      const r = await engine.search({ fen: startFen, moves: uciMoves.slice(0, i), nodes: budget.nodes, multipv: budget.multipv });
      out.push({ lines: r.lines.map((l) => toLine(l.score, l.pv)), depth: r.depth });
    }
    onProgress?.(i + 1, total, out[out.length - 1]!);
    const m = uciMoves[i];
    if (m) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  }
  return out;
}

export interface MoveEval {
  ply: number;
  color: 'w' | 'b';
  uci: string;
  /** Engine's best move in the position before. */
  bestUci: string;
  /** Mover-POV win% before (best play) and after the played move. */
  winBefore: number;
  winAfter: number;
  loss: number;
  /** Mover-POV centipawns before (best) and after (played). */
  cpBefore: number;
  cpAfter: number;
  isBest: boolean;
}

/** Turn position evals into per-move mover-POV win%-loss. */
export function moveEvals(evals: PositionEval[], uciMoves: string[], firstMover: 'w' | 'b'): MoveEval[] {
  const out: MoveEval[] = [];
  for (let i = 0; i < uciMoves.length; i++) {
    const before = evals[i]!;
    const after = evals[i + 1]!;
    const color: 'w' | 'b' = (i % 2 === 0) === (firstMover === 'w') ? 'w' : 'b';
    const uci = uciMoves[i]!;
    const bestUci = before.lines[0]?.uci ?? uci;
    const cpBest = positionCp(before);
    const cpPlayed = -positionCp(after);
    const isBest = bestUci === uci;
    // When the played move is the engine's choice, it lost nothing by definition.
    const cpAfter = isBest ? Math.max(cpPlayed, cpBest) : cpPlayed;
    const cpBefore = Math.max(cpBest, cpAfter);
    const winBefore = winPercent(cpBefore);
    const winAfter = winPercent(cpAfter);
    out.push({ ply: i, color, uci, bestUci, winBefore, winAfter, loss: Math.max(0, winBefore - winAfter), cpBefore, cpAfter, isBest });
  }
  return out;
}

/** White-POV win% per position (for game accuracy and graphs). */
export function whiteWinPercents(evals: PositionEval[], startFen: string): number[] {
  const firstWhite = startFen.split(' ')[1] !== 'b';
  return evals.map((p, i) => {
    const stmWhite = (i % 2 === 0) === firstWhite;
    const cp = positionCp(p);
    return winPercent(stmWhite ? cp : -cp);
  });
}

/**
 * Shallow pass: the best move a quick look (depth 2) would find in each position. Used to
 * tell "deep" moves (only found by calculating further) from obvious ones. Runs after the
 * standard pass so the standard results are unaffected.
 */
export async function shallowBestMoves(engine: EngineClient, startFen: string, uciMoves: string[], signal?: { aborted: boolean }, pace?: () => Promise<void>): Promise<Array<string | null>> {
  const out: Array<string | null> = [];
  const chess = new Chess(startFen);
  for (let i = 0; i < uciMoves.length; i++) {
    if (signal?.aborted) throw new Error('aborted');
    if (chess.isGameOver()) out.push(null);
    else {
      await pace?.();
      const r = await engine.search({ fen: startFen, moves: uciMoves.slice(0, i), depth: 2 });
      out.push(r.bestmove && r.bestmove !== '(none)' ? r.bestmove : null);
    }
    const m = uciMoves[i]!;
    chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  }
  return out;
}
