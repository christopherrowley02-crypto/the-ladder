import type { EngineClient } from '../engine/EngineClient';
import type { Opponent, OpponentContext, OpponentMove } from '../game/opponent';
import { sleep } from '../game/opponent';
import { mathRandom, type Rng } from '../core/rng';
import { decideMove, type BotBrain } from './decide';
import { thinkTimeMs } from './thinkTime';
import { isRated } from '../core/timeControl';
import { mirrorBookMove, mirrorErrorMix, mirrorPersonality, skillForRating, type MirrorProfile } from './mirror';

/** "Play vs Yourself": your own habits, at whatever rating you choose. */
export class MirrorPlayer implements Opponent {
  info: { kind: 'bot'; botId: string; name: string; rating: number };
  readonly brain: BotBrain;
  constructor(
    private profile: MirrorProfile,
    rating: number,
    private engine: EngineClient,
    name: string,
    private rng: Rng = mathRandom,
  ) {
    this.info = { kind: 'bot', botId: 'mirror', name, rating };
    this.brain = {
      personality: 'balanced',
      skill: skillForRating(rating),
      custom: {
        personality: mirrorPersonality(profile),
        book: (fen, color, ply, r) => mirrorBookMove(profile, fen, color, ply, r),
        errorMix: mirrorErrorMix(profile),
      },
    };
  }

  async newGame(): Promise<void> {
    await this.engine.newGame();
  }

  async pickMove(ctx: OpponentContext): Promise<OpponentMove> {
    const t0 = performance.now();
    const d = await decideMove(this.engine, this.brain, { startFen: ctx.startFen, moves: ctx.history.map((m) => m.uci), clockMs: ctx.myClockMs, baseMs: ctx.tc.base * 1000 }, this.rng);
    const shape = (d.phase && this.profile.timeShape[d.phase]) || 1;
    const think = thinkTimeMs({ tc: ctx.tc, clockMs: isRated(ctx.tc) ? ctx.myClockMs : null, incMs: ctx.incMs, ply: ctx.history.length, complexity: d.complexity, rng: this.rng }) * Math.max(0.5, Math.min(1.8, shape));
    const cap = ctx.myClockMs !== null ? ctx.myClockMs * 0.25 : 9000;
    await sleep(Math.min(think, cap) - (performance.now() - t0), ctx.signal);
    return { uci: d.uci, reason: `mirror ${d.reason}` };
  }
}
