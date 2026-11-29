import type { GameRecord } from '../game/types';
import { userScore } from '../game/types';
import type { GameAnalysis } from '../analysis/analyzeGame';
import { RATED_CATEGORIES, type RatedCategory } from '../core/timeControl';
import { DEFAULT_GLICKO, glickoUpdate, type Glicko } from './glicko2';
import { botCalibration, getBot, botRating, ROSTER } from '../bots/roster';
import { gameFeature, qualityRating, QUALITY_MODEL } from './qualityModel';
import { combine, type RatingEstimate } from './combine';

/** Opponent rating/RD for Glicko: calibrated bot rating in this category (RD from its CI). */
export function opponentFor(botId: string, cat: RatedCategory): { rating: number; rd: number } | null {
  if (!ROSTER.some((b) => b.id === botId)) return null;
  const bot = getBot(botId);
  const cal = botCalibration(botId);
  const r = botRating(bot, cat);
  return { rating: r.rating, rd: cal ? Math.max(40, cal.ci / 1.96) : 200 };
}

/** Games that count for rating: timed, finished, vs a ladder bot (not full-strength Stockfish). */
export function isRatedGame(g: GameRecord): g is GameRecord & { category: RatedCategory; botId: string } {
  return g.category !== 'untimed' && !!g.botId && g.botId !== 'stockfish' && g.botId !== 'mirror' && g.result !== '*' && g.mode !== 'engine' && g.mode !== 'mirror';
}

export interface RatingPoint {
  gameId: number;
  date: number;
  estimate: RatingEstimate;
}

export interface CategoryRating {
  cat: RatedCategory;
  glicko: Glicko;
  current: RatingEstimate | null;
  history: RatingPoint[];
}

/** Rebuild every category's rating from scratch (cheap; always consistent with calibration). */
export function computeRatings(games: GameRecord[], analyses: Map<number, GameAnalysis>): Record<RatedCategory, CategoryRating> {
  const out = {} as Record<RatedCategory, CategoryRating>;
  const sorted = [...games].sort((a, b) => a.createdAt - b.createdAt);
  for (const cat of RATED_CATEGORIES) {
    let gl = { ...DEFAULT_GLICKO };
    let rated = 0;
    const feats: number[] = [];
    const history: RatingPoint[] = [];
    for (const g of sorted) {
      if (!isRatedGame(g) || g.category !== cat) continue;
      const opp = opponentFor(g.botId, cat);
      if (!opp) continue;
      gl = glickoUpdate(gl, [{ ...opp, score: userScore(g) }]);
      rated++;
      const a = g.id !== undefined ? analyses.get(g.id) : undefined;
      const q = a?.quality[a.userColor];
      const fv = q && q.n >= 10 ? gameFeature(q, QUALITY_MODEL.feature) : null;
      if (fv !== null) feats.push(fv);
      const qe = qualityRating(feats, cat);
      const est = combine(cat, { rating: gl.rating, rd: gl.rd }, qe ? { rating: qe.rating, se: qe.se, games: qe.games } : null, rated, feats.length);
      if (est && g.id !== undefined) history.push({ gameId: g.id, date: g.createdAt, estimate: est });
    }
    out[cat] = { cat, glicko: gl, current: history.at(-1)?.estimate ?? null, history };
  }
  return out;
}
