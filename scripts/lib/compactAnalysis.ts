import type { EngineClient } from '../../src/engine/EngineClient';
import { evaluateGame, moveEvals, ANALYSIS_BUDGET } from '../../src/analysis/engineEval';

/** Compact per-game analysis record used by calibration (no engine re-runs needed to refit). */
export interface CompactAnalysis {
  /** Per ply: [winBefore, winAfter, isBest(0/1)] mover-POV, rounded to 0.01. */
  plies: Array<[number, number, number]>;
  /** FEN before each ply is not stored; phases are recomputed from moves. */
  moves: string;
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export async function analyzeCompact(engine: EngineClient, moves: string): Promise<CompactAnalysis> {
  const uci = moves.split(' ').filter(Boolean);
  const evals = await evaluateGame(engine, START, uci, ANALYSIS_BUDGET.standard);
  const me = moveEvals(evals, uci, 'w');
  const r = (x: number) => Math.round(x * 100) / 100;
  return { plies: me.map((m) => [r(m.winBefore), r(m.winAfter), m.isBest ? 1 : 0]), moves };
}
