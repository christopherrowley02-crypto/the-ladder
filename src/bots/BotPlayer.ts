import type { EngineClient } from '../engine/EngineClient';
import type { Opponent, OpponentContext, OpponentMove } from '../game/opponent';
import { sleep } from '../game/opponent';
import { mathRandom, type Rng } from '../core/rng';
import { decideMove } from './decide';
import { botRating, botSkill, type BotDef } from './roster';
import { thinkTimeMs } from './thinkTime';
import { isRated } from '../core/timeControl';

/** A ladder bot as a game opponent: decides with the strength layer, then "thinks". */
export class BotPlayer implements Opponent {
  info: { kind: 'bot'; botId: string; name: string; rating: number };
  constructor(
    readonly bot: BotDef,
    private engine: EngineClient,
    private rng: Rng = mathRandom,
    category: 'bullet' | 'blitz' | 'rapid' | 'untimed' = 'blitz',
  ) {
    const cat = category === 'untimed' ? 'blitz' : category;
    this.info = { kind: 'bot', botId: bot.id, name: bot.name, rating: botRating(bot, cat).rating };
  }

  async newGame(): Promise<void> {
    await this.engine.newGame();
  }

  async pickMove(ctx: OpponentContext): Promise<OpponentMove> {
    const t0 = performance.now();
    const d = await decideMove(
      this.engine,
      { personality: this.bot.personality, skill: botSkill(this.bot) },
      { startFen: ctx.startFen, moves: ctx.history.map((m) => m.uci), clockMs: ctx.myClockMs, baseMs: ctx.tc.base * 1000 },
      this.rng,
    );
    const think = thinkTimeMs({ tc: ctx.tc, clockMs: isRated(ctx.tc) ? ctx.myClockMs : null, incMs: ctx.incMs, ply: ctx.history.length, complexity: d.complexity, rng: this.rng });
    const elapsed = performance.now() - t0;
    await sleep(think - elapsed, ctx.signal);
    return { uci: d.uci, reason: d.reason };
  }
}
