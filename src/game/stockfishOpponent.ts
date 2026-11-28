import type { EngineClient } from '../engine/EngineClient';
import type { Opponent, OpponentContext, OpponentMove } from './opponent';

/** Full-strength Stockfish (milestone 1 opponent; also a sparring option). */
export class StockfishOpponent implements Opponent {
  info = { kind: 'bot' as const, botId: 'stockfish', name: 'Stockfish 19 (lite NNUE)', rating: 3000 };
  constructor(private engine: EngineClient) {}

  async newGame(): Promise<void> {
    await this.engine.newGame();
  }

  async pickMove(ctx: OpponentContext): Promise<OpponentMove> {
    const budget = ctx.myClockMs === null ? 1000 : Math.min(1500, Math.max(50, ctx.myClockMs / 40 + ctx.incMs * 0.5));
    const res = await this.engine.search({ fen: ctx.fen, movetime: Math.round(budget) });
    if (ctx.signal.aborted) throw new DOMException('aborted', 'AbortError');
    return { uci: res.bestmove, reason: 'engine' };
  }
}
