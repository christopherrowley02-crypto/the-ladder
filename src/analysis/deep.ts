import type { EngineClient } from '../engine/EngineClient';
import type { GameRecord } from '../game/types';
import { ANALYSIS_BUDGET } from './engineEval';
import type { GameAnalysis } from './analyzeGame';
import { Chess } from 'chess.js';

/**
 * "Deep" setting: re-check each critical moment with a much larger budget and update
 * the recommended move/line. Classifications and stats stay on the STANDARD pass so
 * they remain comparable across games (PLAN R6).
 */
export async function refineCritical(engine: EngineClient, game: GameRecord, a: GameAnalysis, onDone?: (n: number) => void, pace?: () => Promise<void>): Promise<GameAnalysis> {
  const budget = ANALYSIS_BUDGET.deep;
  const critical = [];
  let n = 0;
  for (const c of a.critical) {
    const moves = game.moves.slice(0, c.ply).map((m) => m.uci);
    await pace?.();
    const r = await engine.search({ fen: game.startFen, moves, nodes: budget.nodes, multipv: budget.multipv });
    const top = r.lines[0];
    if (top?.pv[0] && top.pv[0] !== c.bestUci) {
      const ch = new Chess(c.fenBefore);
      const sans: string[] = [];
      for (const u of top.pv.slice(0, 6)) {
        try {
          sans.push(ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
        } catch {
          break;
        }
      }
      critical.push({ ...c, bestUci: top.pv[0], bestSan: sans[0] ?? c.bestSan, bestLine: sans, why: c.why.replace(/Better was [^.]+\.$/, `Better was ${sans[0] ?? c.bestSan} (deep check).`) });
    } else critical.push(c);
    onDone?.(++n);
  }
  return { ...a, critical };
}
