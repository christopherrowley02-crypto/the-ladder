import type { Phase } from '../analysis/phases';
import type { GameRecord } from '../game/types';
import { userScore } from '../game/types';
import type { GameAnalysis } from '../analysis/analyzeGame';
import { moveAccuracy } from '../core/winprob';
import normsJson from '../data/skillNorms.json';

/**
 * Skill ratings (1–100). Each skill is a measurable quantity from your analysed games,
 * compared with real Lichess players of known rating who were analysed the same way
 * (scripts/norms). We fit E[value | rating, time control] and invert it, so every score
 * is "you play this part of the game like a ~X-rated player", mapped onto 1–100:
 *   score = (rating − 400) / 24   (Lichess 1600 ≈ 50, 2800 ≈ 100), clamped to 1–100.
 */
export type SkillId =
  | 'opening'
  | 'middlegame'
  | 'endgame'
  | 'calcAccuracy'
  | 'calcDepth'
  | 'calcSpeed'
  | 'safety'
  | 'clock'
  | 'conversion'
  | 'defense'
  | 'openingDepth';

export const SKILL_INFO: Record<SkillId, { label: string; what: string; unit: 'move' | 'game'; minN: number }> = {
  opening: { label: 'Opening play', what: 'Move accuracy in the first phase of the game (contested positions).', unit: 'move', minN: 40 },
  middlegame: { label: 'Middlegame', what: 'Move accuracy in the middlegame (contested positions).', unit: 'move', minN: 60 },
  endgame: { label: 'Endgame', what: 'Move accuracy once few pieces remain (contested positions).', unit: 'move', minN: 30 },
  calcAccuracy: { label: 'Calculation accuracy', what: 'Finding the move in positions where only one move holds.', unit: 'move', minN: 15 },
  calcDepth: { label: 'Calculation depth', what: 'Finding the engine’s move in positions where a quick (depth-2) look picks something else, i.e. the move needs deeper calculation.', unit: 'move', minN: 40 },
  calcSpeed: { label: 'Calculation speed', what: 'Move accuracy on the moves you play faster than your usual pace (contested positions).', unit: 'move', minN: 60 },
  safety: { label: 'Blunder avoidance', what: 'How rarely you make big errors (≥ 20% winning chances) in contested positions.', unit: 'move', minN: 60 },
  clock: { label: 'Under time pressure', what: 'Move accuracy with little time left (under 10% of your starting clock, at least 10 s), in contested positions.', unit: 'move', minN: 20 },
  conversion: { label: 'Converting wins', what: 'Winning the games where you reached a winning position.', unit: 'game', minN: 4 },
  defense: { label: 'Defence', what: 'Move accuracy when you are worse (10–35% winning chances).', unit: 'move', minN: 30 },
  openingDepth: { label: 'Opening knowledge', what: 'How many of your moves stay within known opening theory.', unit: 'game', minN: 6 },
};

export const SKILL_ORDER: SkillId[] = ['opening', 'middlegame', 'endgame', 'calcAccuracy', 'calcDepth', 'calcSpeed', 'safety', 'clock', 'conversion', 'defense', 'openingDepth'];

/** Normalised per-ply input shared by the app and the norms script. */
export interface SkillPly {
  mine: boolean;
  winBefore: number;
  loss: number;
  secondLoss: number;
  /** Played the engine's best move. */
  isBest: boolean;
  shallowAgree: boolean | null;
  phase: Phase;
  /** Time spent on the move and the clock before it (ms), null when untimed/unknown. */
  timeMs: number | null;
  clockBeforeMs: number | null;
  ply: number;
}

export interface SkillGameInput {
  cat: 'bullet' | 'blitz' | 'rapid' | 'untimed';
  baseMs: number;
  /** User's score (1, ½, 0). */
  score: number;
  /** How many of the player's own moves were in opening theory. */
  ownBookMoves: number | null;
  plies: SkillPly[];
}

export type Observations = Partial<Record<SkillId, number[]>>;

const CRITICAL = 10; // the second-best move is ≥ 10 win%-points worse: only one move holds
const SUCCESS = 3; // found it if the loss is < 3 win%-points

/** Turn one game into skill observations (values per move or per game). */
export function observe(g: SkillGameInput): Observations {
  const o: Observations = {};
  const push = (k: SkillId, v: number) => (o[k] ??= []).push(v);
  const mine = g.plies.filter((p) => p.mine);
  const times = mine.map((p) => p.timeMs).filter((t): t is number => t !== null && t > 0);
  const median = times.length ? [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)]! : null;
  for (const p of mine) {
    const contested = p.winBefore >= 10 && p.winBefore <= 90;
    if (contested) {
      push(p.phase === 'opening' ? 'opening' : p.phase === 'middlegame' ? 'middlegame' : 'endgame', moveAccuracy(p.loss));
      push('safety', p.loss >= 20 ? 0 : 1);
      if (p.winBefore <= 35) push('defense', moveAccuracy(p.loss));
      if (g.baseMs > 0 && p.clockBeforeMs !== null && p.ply >= 2 && p.clockBeforeMs < Math.max(10_000, g.baseMs * 0.1)) push('clock', moveAccuracy(p.loss));
      if (p.secondLoss >= CRITICAL) push('calcAccuracy', p.loss < SUCCESS ? 1 : 0);
      if (p.shallowAgree === false) {
        const found = p.isBest || p.loss < 1 ? 1 : 0;
        push('calcDepth', found);
      }
      if (median !== null && p.timeMs !== null && p.timeMs < median) push('calcSpeed', moveAccuracy(p.loss));
    }
  }
  // Game-level: conversion and defence (two consecutive own moves past the threshold).
  const w = mine.map((p) => Math.max(0, p.winBefore - p.loss));
  const reached = (f: (x: number) => boolean) => w.some((x, i) => i > 0 && f(x) && f(w[i - 1]!));
  if (reached((x) => x >= 85)) push('conversion', g.score === 1 ? 1 : 0);
  if (g.ownBookMoves !== null) push('openingDepth', g.ownBookMoves);
  return o;
}

/* ---------------------------------------------------------------- norms */

export interface SkillNorm {
  /** E[value] = c0 + c1·x + offset[cat], x = (rating − 1500)/1000 (blitz offset = 0). */
  c0: number;
  c1: number;
  offset: Record<'bullet' | 'blitz' | 'rapid', number>;
  /** SD of one observation around the curve. */
  sigma: number;
  n: number;
  range: [number, number];
}

export interface SkillNorms {
  generatedAt: string | null;
  source: string;
  norms: Partial<Record<SkillId, SkillNorm>>;
}

export const SKILL_NORMS = normsJson as SkillNorms;

export const scoreFromRating = (r: number) => Math.max(1, Math.min(100, Math.round((r - 400) / 24)));

export interface SkillScore {
  id: SkillId;
  score: number | null;
  /** Rating (Lichess scale) this part of your game plays like. */
  ratingEq: number | null;
  /** ± in score points (~1 SD). */
  plusMinus: number | null;
  n: number;
  /** Raw value (accuracy %, success rate %, moves…) for display. */
  raw: number | null;
  /** Enough observations for the skill's own minimum. */
  confident: boolean;
  /** Share of the estimate that comes from this skill's own evidence (0–1); the rest is your overall rating. */
  weight: number;
}

/**
 * Prior for partial pooling: each skill starts at your overall rating and moves away
 * from it as skill-specific evidence accumulates. PRIOR_SD is an assumption: how far
 * one skill typically sits from a player's overall level (Lichess points).
 */
export const PRIOR_SD = 250;

/** Estimate one skill from pooled observations, adjusting each for its time control. */
export function scoreSkill(
  id: SkillId,
  obs: Array<{ v: number; cat: SkillGameInput['cat'] }>,
  norms: SkillNorms = SKILL_NORMS,
  prior: { rating: number; sd: number } | null = null,
): SkillScore {
  const n = obs.length;
  const raw = n ? obs.reduce((a, o) => a + o.v, 0) / n : null;
  const norm = norms.norms[id];
  const none: SkillScore = { id, score: null, ratingEq: null, plusMinus: null, n, raw, confident: false, weight: 0 };
  if (!norm || !(norm.c1 > 0)) return none;
  // Evidence from this skill alone (observations within a game are correlated: SE inflated 1.5×).
  let dataRating: number | null = null;
  let dataSe = Infinity;
  if (n) {
    const adj = obs.reduce((a, o) => a + o.v - norm.offset[o.cat === 'untimed' ? 'rapid' : o.cat], 0) / n;
    dataRating = Math.max(200, Math.min(3000, 1500 + (1000 * (adj - norm.c0)) / norm.c1));
    dataSe = (1.5 * norm.sigma * 1000) / Math.sqrt(n) / norm.c1;
  }
  let rating: number;
  let sd: number;
  let weight: number;
  if (prior) {
    const wd = dataRating === null ? 0 : 1 / dataSe ** 2;
    const wp = 1 / prior.sd ** 2;
    rating = (wd * (dataRating ?? 0) + wp * prior.rating) / (wd + wp);
    sd = 1 / Math.sqrt(wd + wp);
    weight = wd / (wd + wp);
  } else {
    if (dataRating === null) return none;
    rating = dataRating;
    sd = dataSe;
    weight = 1;
  }
  return {
    id,
    score: scoreFromRating(rating),
    ratingEq: Math.round(rating / 10) * 10,
    plusMinus: Math.round(sd / 24),
    n,
    raw,
    confident: n >= SKILL_INFO[id].minN,
    weight,
  };
}

/* ---------------------------------------------------------------- app adapter */

export function skillInputFromGame(g: GameRecord, a: GameAnalysis): SkillGameInput {
  const plies: SkillPly[] = a.moves.map((m, i) => {
    const rec = g.moves[i];
    const clockBefore = rec && rec.clockAfterMs !== null ? rec.clockAfterMs + rec.timeSpentMs - g.incSec * 1000 : null;
    return {
      mine: m.color === g.userColor,
      winBefore: m.winBefore,
      loss: m.loss,
      secondLoss: m.secondLoss,
      isBest: m.uci === m.bestUci,
      shallowAgree: m.shallowAgree ?? null,
      phase: m.phase,
      timeMs: g.baseSec > 0 ? m.timeSpentMs : null,
      clockBeforeMs: clockBefore,
      ply: i,
    };
  });
  let ownBook: number | null = null;
  if (a.opening) ownBook = a.moves.filter((m) => m.color === g.userColor && m.ply <= a.opening!.lastBookPly).length;
  return { cat: g.category, baseMs: g.baseSec * 1000, score: userScore(g), ownBookMoves: ownBook, plies };
}

export interface SkillReport {
  skills: SkillScore[];
  /** Opening variety 0–100 (style, not skill): normalised entropy of your first two moves. */
  variety: { score: number; distinct: number; games: number } | null;
  games: number;
}

/** Skills from your most recent analysed games (default: the last 40). */
export function computeSkills(
  games: GameRecord[],
  analyses: Map<number, GameAnalysis>,
  lastN = 40,
  norms: SkillNorms = SKILL_NORMS,
  /** Your overall rating (Lichess), if known: skills are pooled toward it. */
  overall: number | null = null,
): SkillReport {
  const recent = games
    .filter((g) => g.result !== '*' && g.id !== undefined && analyses.has(g.id))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, lastN);
  const pooled: Partial<Record<SkillId, Array<{ v: number; cat: SkillGameInput['cat'] }>>> = {};
  for (const g of recent) {
    const input = skillInputFromGame(g, analyses.get(g.id!)!);
    for (const [k, vs] of Object.entries(observe(input)) as Array<[SkillId, number[]]>) for (const v of vs) (pooled[k] ??= []).push({ v, cat: input.cat });
  }
  const prior = overall === null ? null : { rating: overall, sd: PRIOR_SD };
  const skills = SKILL_ORDER.map((id) => scoreSkill(id, pooled[id] ?? [], norms, prior));
  // Variety: entropy of (colour, first two own moves) choices.
  const keys = recent.map((g) => `${g.userColor}:${g.moves.filter((m) => m.color === g.userColor).slice(0, 2).map((m) => m.san).join(' ')}`);
  let variety: SkillReport['variety'] = null;
  if (keys.length >= 4) {
    const counts = new Map<string, number>();
    for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
    const H = [...counts.values()].reduce((h, c) => h - (c / keys.length) * Math.log(c / keys.length), 0);
    const Hmax = Math.log(Math.min(keys.length, 12));
    variety = { score: Math.max(1, Math.round((100 * H) / Hmax)), distinct: counts.size, games: keys.length };
  }
  return { skills, variety, games: recent.length };
}
