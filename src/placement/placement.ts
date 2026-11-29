import { ROSTER, botRating, type BotDef } from '../bots/roster';
import type { PersonalityId } from '../bots/personalities';
import { kvGet, kvSet } from '../db/db';
import type { GameRecord } from '../game/types';
import { userScore } from '../game/types';
import type { RatedCategory } from '../core/timeControl';
import type { CategoryRating } from '../profile/ratings';
import { lichessToChesscom } from '../profile/conversion';

/**
 * Placement test: 20 games across time controls against ladder bots chosen by an
 * adaptive staircase (bigger steps early, smaller later), rotating opponent styles so
 * every skill gets exercised. Placement games count toward your rating and profile,
 * not ladder progress.
 */
export const PLACEMENT_PLAN: readonly string[] = [
  '10+0', '10+0', '5+0', '5+3', '3+2', '10+5', '3+0', '5+0', '2+1', '1+0',
  '5+3', '10+0', '3+2', '3+0', '2+1', '1+0', '5+0', '10+5', '3+2', '10+0',
];
export const PLACEMENT_GAMES = PLACEMENT_PLAN.length;

export interface PlacementGame {
  gameId: number;
  botId: string;
  tcId: string;
  color: 'w' | 'b';
  score: number;
  /** Opponent's rating when played. */
  oppRating: number;
}

export interface PlacementState {
  startedAt: number;
  /** Current staircase target (Lichess blitz scale). */
  target: number;
  firstColor: 'w' | 'b';
  games: PlacementGame[];
  finishedAt?: number;
}

const KEY = 'placement';

export async function getPlacement(): Promise<PlacementState | null> {
  return kvGet<PlacementState | null>(KEY, null);
}

export async function savePlacement(s: PlacementState | null): Promise<void> {
  await kvSet(KEY, s);
}

export function newPlacement(startTarget = 1400, rand = Math.random()): PlacementState {
  return { startedAt: Date.now(), target: Math.max(800, Math.min(2400, startTarget)), firstColor: rand < 0.5 ? 'w' : 'b', games: [] };
}

/** Staircase step after game i (0-based). */
export function stepFor(i: number): number {
  return i < 6 ? 200 : i < 12 ? 120 : 70;
}

/** Pick the opponent nearest the target, preferring styles you've faced least in placement. */
export function pickOpponent(state: PlacementState, roster: BotDef[] = ROSTER): BotDef {
  const used = new Map<PersonalityId, number>();
  for (const g of state.games) {
    const b = roster.find((x) => x.id === g.botId);
    if (b) used.set(b.personality, (used.get(b.personality) ?? 0) + 1);
  }
  const lastBot = state.games.at(-1)?.botId;
  for (const window of [130, 220, 400, 5000]) {
    const near = roster.filter((b) => Math.abs(botRating(b, 'blitz').rating - state.target) <= window && b.id !== lastBot);
    if (!near.length) continue;
    near.sort((a, b) => (used.get(a.personality) ?? 0) - (used.get(b.personality) ?? 0) || Math.abs(botRating(a, 'blitz').rating - state.target) - Math.abs(botRating(b, 'blitz').rating - state.target));
    return near[0]!;
  }
  return roster[0]!;
}

export interface NextPlacementGame {
  index: number;
  tcId: string;
  color: 'w' | 'b';
  bot: BotDef;
}

export function nextGame(state: PlacementState): NextPlacementGame | null {
  const index = state.games.length;
  if (index >= PLACEMENT_GAMES) return null;
  const color = index % 2 === 0 ? state.firstColor : state.firstColor === 'w' ? 'b' : 'w';
  return { index, tcId: PLACEMENT_PLAN[index]!, color, bot: pickOpponent(state) };
}

/** Record a finished placement game and move the staircase. */
export function recordGame(state: PlacementState, g: GameRecord): PlacementState {
  if (g.id === undefined || !g.botId || state.games.some((x) => x.gameId === g.id)) return state;
  const score = userScore(g);
  const i = state.games.length;
  const bot = ROSTER.find((b) => b.id === g.botId);
  const games = [...state.games, { gameId: g.id, botId: g.botId, tcId: g.tcId, color: g.userColor, score, oppRating: bot ? botRating(bot, 'blitz').rating : 0 }];
  const target = Math.max(700, Math.min(2600, state.target + stepFor(i) * (score - 0.5) * 2));
  const next: PlacementState = { ...state, games, target };
  if (games.length >= PLACEMENT_GAMES) next.finishedAt = Date.now();
  return next;
}

/** Hook for finished games: advances the placement test when a placement game is saved. */
export async function onPlacementGameSaved(g: GameRecord): Promise<void> {
  if (g.mode !== 'placement') return;
  const s = await getPlacement();
  if (!s || s.finishedAt) return;
  await savePlacement(recordGame(s, g));
}

/** Highest ladder rung whose bot is at least ~50 points below `rating` (for "jump the ladder"). */
export function rungForRating(rating: number): number {
  let best = 0;
  ROSTER.forEach((b, i) => {
    if (botRating(b, 'blitz').rating <= rating - 50) best = i;
  });
  return best;
}

/**
 * One headline number: inverse-variance blend of your bullet, blitz and rapid estimates
 * (Lichess scale), shown with an 80% range and the Chess.com blitz equivalent.
 */
export function baseRating(ratings: Record<RatedCategory, CategoryRating>): { mostLikely: number; low: number; high: number; chesscom: number; cats: RatedCategory[] } | null {
  const parts = (['bullet', 'blitz', 'rapid'] as const).map((c) => ratings[c].current).filter((e): e is NonNullable<typeof e> => !!e);
  if (!parts.length) return null;
  const w = parts.map((e) => 1 / (e.se * e.se));
  const W = w.reduce((a, b) => a + b, 0);
  const est = parts.reduce((s, e, i) => s + e.mostLikely * w[i]!, 0) / W;
  // Categories disagree a little by nature; don't let pooling claim more certainty than the best single one.
  const se = Math.max(Math.sqrt(1 / W), Math.min(...parts.map((e) => e.se)) * 0.8);
  const r10 = (x: number) => Math.round(x / 10) * 10;
  return { mostLikely: r10(est), low: r10(est - 1.2816 * se), high: r10(est + 1.2816 * se), chesscom: r10(lichessToChesscom(est, 'blitz').rating), cats: parts.map((e) => e.cat) };
}
