import { Chess } from 'chess.js';
import type { GameRecord } from '../game/types';
import type { GameAnalysis } from '../analysis/analyzeGame';
import type { Phase } from '../analysis/phases';
import type { PatternId } from '../analysis/patterns';
import type { MoveFeatures } from './features';
import { positionKey } from './features';
import type { Personality } from './personalities';
import { ROSTER, botCalibration, botSkill } from './roster';
import { weightedIndex, type Rng } from '../core/rng';

/**
 * "Play vs Yourself": a bot built from your own games. Everything here is derived from
 * your analysed games; the overall level is set separately (any rating) through the
 * calibrated skill curve, so it is "you, at that rating".
 */

/** Approximate per-move rates for a typical club player (used as the neutral reference). */
export const TYPICAL = { check: 0.06, capture: 0.21, sacrifice: 0.03, pawnStorm: 0.025, flank: 0.03, kingWalk: 0.02, queenTradeGames: 0.4, castleMove: 9 };

export interface MirrorProfile {
  games: number;
  analysed: number;
  rates: { check: number; capture: number; sacrifice: number; pawnStorm: number; flank: number; kingWalk: number };
  queenTradeGames: number;
  castleMove: number | null;
  /** Share of your contested moves that were small (2–10), mid (10–20) or big (20+) errors. */
  errors: { small: number; mid: number; big: number };
  /** Phase accuracy minus your overall accuracy (accuracy points). */
  phaseGap: Partial<Record<Phase, number>>;
  /** Your time per move in each phase relative to your average. */
  timeShape: Partial<Record<Phase, number>>;
  /** Pattern frequency per analysed game. */
  patterns: Partial<Record<PatternId, number>>;
  /** Your own opening moves: position → moves you played there (with counts). */
  book: { w: Record<string, Record<string, number>>; b: Record<string, Record<string, number>> };
  /** Typical number of your own moves before leaving your usual lines. */
  bookPlies: number;
  /** Favourite first moves, for the summary. */
  firstMoves: { w: Array<[string, number]>; b: Array<[string, number]> };
}

export const MIRROR_MIN_GAMES = 5;

export function buildMirrorProfile(games: GameRecord[], analyses: Map<number, GameAnalysis>): MirrorProfile {
  const finished = games.filter((g) => g.result !== '*' && g.moves.length >= 10);
  const analysed = finished.filter((g) => g.id !== undefined && analyses.has(g.id));
  let moves = 0;
  const cnt = { check: 0, capture: 0, sacrifice: 0, pawnStorm: 0, flank: 0, kingWalk: 0 };
  let qt = 0;
  const castles: number[] = [];
  let contested = 0;
  const err = { small: 0, mid: 0, big: 0 };
  const phaseAcc: Partial<Record<Phase, { s: number; n: number }>> = {};
  let accSum = 0;
  let accN = 0;
  const phaseTime: Partial<Record<Phase, { s: number; n: number }>> = {};
  let timeSum = 0;
  let timeN = 0;
  const patterns: Partial<Record<PatternId, number>> = {};
  for (const g of analysed) {
    const a = analyses.get(g.id!)!;
    let queenTradeHere = false;
    for (const m of a.moves) {
      if (m.color !== g.userColor) {
        if ((m.flags ?? '').includes('Q')) queenTradeHere = true;
        continue;
      }
      moves++;
      const f = m.flags ?? '';
      if (f.includes('+')) cnt.check++;
      if (f.includes('x')) cnt.capture++;
      if (f.includes('S') && m.loss < 5) cnt.sacrifice++;
      if (f.includes('P')) cnt.pawnStorm++;
      if (f.includes('F')) cnt.flank++;
      if (f.includes('K')) cnt.kingWalk++;
      if (f.includes('Q')) queenTradeHere = true;
      if (f.includes('O') || f.includes('o')) castles.push(Math.floor(m.ply / 2) + 1);
      if (m.winBefore >= 10 && m.winBefore <= 90) {
        contested++;
        if (m.loss >= 20) err.big++;
        else if (m.loss >= 10) err.mid++;
        else if (m.loss >= 2) err.small++;
      }
      const pa = (phaseAcc[m.phase] ??= { s: 0, n: 0 });
      pa.s += m.accuracy;
      pa.n++;
      accSum += m.accuracy;
      accN++;
      if (g.baseSec > 0 && m.ply >= 2) {
        const pt = (phaseTime[m.phase] ??= { s: 0, n: 0 });
        pt.s += m.timeSpentMs;
        pt.n++;
        timeSum += m.timeSpentMs;
        timeN++;
      }
    }
    if (queenTradeHere) qt++;
    for (const p of a.patterns) if (p.color === g.userColor) patterns[p.id] = (patterns[p.id] ?? 0) + 1;
  }
  const overall = accN ? accSum / accN : 0;
  const phaseGap: MirrorProfile['phaseGap'] = {};
  for (const [k, v] of Object.entries(phaseAcc)) if (v.n >= 8) phaseGap[k as Phase] = v.s / v.n - overall;
  const timeShape: MirrorProfile['timeShape'] = {};
  const avgT = timeN ? timeSum / timeN : 0;
  for (const [k, v] of Object.entries(phaseTime)) if (v.n >= 8 && avgT > 0) timeShape[k as Phase] = v.s / v.n / avgT;
  for (const k of Object.keys(patterns) as PatternId[]) patterns[k] = patterns[k]! / Math.max(1, analysed.length);

  // Opening book from *all* finished games, however short (analysis not needed).
  const book: MirrorProfile['book'] = { w: {}, b: {} };
  const firsts = { w: new Map<string, number>(), b: new Map<string, number>() };
  const depths: number[] = [];
  for (const g of games.filter((x) => x.result !== '*')) {
    if (!g.startFen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')) continue;
    const c = new Chess();
    let own = 0;
    for (let i = 0; i < Math.min(g.moves.length, 24); i++) {
      const m = g.moves[i]!;
      if (m.color === g.userColor) {
        const key = positionKey(c.fen());
        const slot = (book[g.userColor][key] ??= {});
        slot[m.uci] = (slot[m.uci] ?? 0) + 1;
        if (own === 0) firsts[g.userColor].set(m.san, (firsts[g.userColor].get(m.san) ?? 0) + 1);
        own++;
      }
      c.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] });
    }
    const a = g.id !== undefined ? analyses.get(g.id) : undefined;
    if (a?.opening) depths.push(Math.max(1, Math.floor(((a.opening.leftTheoryPly ?? a.opening.lastBookPly + 1) + 1) / 2)));
  }
  const median = (xs: number[]) => (xs.length ? [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)]! : 5);
  const top = (m: Map<string, number>) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3);
  return {
    games: finished.length,
    analysed: analysed.length,
    rates: {
      check: cnt.check / Math.max(1, moves),
      capture: cnt.capture / Math.max(1, moves),
      sacrifice: cnt.sacrifice / Math.max(1, moves),
      pawnStorm: cnt.pawnStorm / Math.max(1, moves),
      flank: cnt.flank / Math.max(1, moves),
      kingWalk: cnt.kingWalk / Math.max(1, moves),
    },
    queenTradeGames: analysed.length ? qt / analysed.length : TYPICAL.queenTradeGames,
    castleMove: castles.length ? castles.reduce((x, y) => x + y, 0) / castles.length : null,
    errors: contested ? { small: err.small / contested, mid: err.mid / contested, big: err.big / contested } : { small: 0.28, mid: 0.07, big: 0.05 },
    phaseGap,
    timeShape,
    patterns,
    book,
    bookPlies: Math.min(14, Math.max(2, median(depths) + 1)) * 2,
    firstMoves: { w: top(firsts.w), b: top(firsts.b) },
  };
}

/** Bias weight (win%-points) from how much more/less often you do something than typical. */
function lean(rate: number, typical: number, k = 1.6, cap = 3): number {
  const r = Math.max(0.2, Math.min(5, (rate + 0.002) / typical));
  return Math.max(-cap, Math.min(cap, k * Math.log(r)));
}

/** A Personality whose move preferences and weak spots are yours. */
export function mirrorPersonality(p: MirrorProfile): Personality {
  const w = {
    check: lean(p.rates.check, TYPICAL.check),
    capture: lean(p.rates.capture, TYPICAL.capture, 1.2),
    sacrifice: lean(p.rates.sacrifice, TYPICAL.sacrifice),
    storm: lean(p.rates.pawnStorm, TYPICAL.pawnStorm),
    flank: lean(p.rates.flank, TYPICAL.flank),
    kingWalk: lean(p.rates.kingWalk, TYPICAL.kingWalk, 1.0),
    queenTrade: lean(p.queenTradeGames, TYPICAL.queenTradeGames, 2.0),
    castle: p.castleMove === null ? -1 : Math.max(-2, Math.min(2, (TYPICAL.castleMove - p.castleMove) / 3)),
  };
  // Weaker phases → more errors and looser choices there; stronger phases → fewer.
  const phaseErr: Personality['phaseErr'] = {};
  const phaseTemp: Personality['phaseTemp'] = {};
  for (const [ph, gap] of Object.entries(p.phaseGap)) {
    phaseErr[ph as Phase] = Math.exp(-gap / 6);
    phaseTemp[ph as Phase] = Math.exp(-gap / 10);
  }
  return {
    id: 'balanced',
    name: 'You',
    blurb: 'Built from your own games.',
    bias: (f: MoveFeatures) =>
      (f.check ? w.check : 0) +
      (f.capture ? w.capture : 0) +
      (f.sacrifice ? w.sacrifice : 0) +
      (f.pawnStorm ? w.storm : 0) +
      (f.flankThrust ? w.flank : 0) +
      (f.kingWalk ? w.kingWalk : 0) +
      (f.queenTrade ? w.queenTrade : 0) +
      (f.castle ? w.castle : 0),
    phaseTemp,
    phaseNodes: {},
    phaseErr,
    appeal: {
      capture: 1 + Math.max(0, w.capture) / 2,
      check: 1 + Math.max(0, w.check) / 2,
      threat: 1.5,
      development: 1,
      pawn: 1 + Math.max(0, w.flank) / 2,
      queen: 0.8,
    },
  };
}

/** Error-type mix from your own mistake profile (and recurring tactical misses). */
export function mirrorErrorMix(p: MirrorProfile): { blunder: number; missTactic: number; drift: number } {
  const missed = (p.patterns.missedFork ?? 0) + (p.patterns.missedFreeCapture ?? 0) + (p.patterns.missedMate ?? 0);
  const hung = (p.patterns.hungPiece ?? 0) + (p.patterns.allowedFork ?? 0) + (p.patterns.allowedMate ?? 0);
  const blunder = p.errors.big + 0.03 * hung;
  const missTactic = p.errors.mid + 0.03 * missed;
  const drift = p.errors.small * 0.25;
  const t = blunder + missTactic + drift || 1;
  return { blunder: blunder / t, missTactic: missTactic / t, drift: drift / t };
}

/** Pick your own opening move in this position (null when you have no history here). */
export function mirrorBookMove(p: MirrorProfile, fen: string, color: 'w' | 'b', ply: number, rng: Rng): string | null {
  if (ply >= p.bookPlies) return null;
  const slot = p.book[color][positionKey(fen)];
  if (!slot) return null;
  const entries = Object.entries(slot);
  return entries[weightedIndex(entries.map(([, n]) => n), rng)]![0];
}

/**
 * Skill for a target rating (Lichess blitz scale), interpolated along the calibrated
 * bots (skill → rating is monotone), extrapolated linearly at the ends.
 */
export function skillForRating(rating: number): number {
  const pts = ROSTER.map((b) => ({ s: botSkill(b), r: botCalibration(b.id)?.ratings.blitz ?? null }))
    .filter((p): p is { s: number; r: number } => p.r !== null)
    .sort((a, b) => a.r - b.r);
  if (pts.length < 2) return Math.max(0.02, Math.min(0.75, (rating - 550) / 4200));
  const n = pts.length;
  const lo = pts[0]!;
  const hi = pts[n - 1]!;
  const slope = (hi.s - lo.s) / (hi.r - lo.r);
  let s: number;
  if (rating <= lo.r) s = lo.s + (rating - lo.r) * slope;
  else if (rating >= hi.r) s = hi.s + (rating - hi.r) * slope;
  else {
    let i = 1;
    while (pts[i]!.r < rating) i++;
    const a = pts[i - 1]!;
    const b = pts[i]!;
    s = a.s + ((rating - a.r) / Math.max(1, b.r - a.r)) * (b.s - a.s);
  }
  return Math.max(0.02, Math.min(0.75, s));
}

/** Plain-English summary of what the mirror learned. */
export function mirrorSummary(p: MirrorProfile): string[] {
  const out: string[] = [];
  const fmt = (xs: Array<[string, number]>) => xs.map(([m, n]) => `${m} (${n})`).join(', ');
  if (p.firstMoves.w.length) out.push(`As White it opens like you: ${fmt(p.firstMoves.w)}.`);
  if (p.firstMoves.b.length) out.push(`As Black it answers like you: ${fmt(p.firstMoves.b)}.`);
  const cmp = (rate: number, typ: number, what: string) => {
    const r = rate / typ;
    if (r >= 1.4) out.push(`You ${what} ${r.toFixed(1)}× as often as a typical player — so does your mirror.`);
    else if (r <= 0.6 && rate > 0) out.push(`You ${what} less than most players (${Math.round(r * 100)}% of typical).`);
  };
  cmp(p.rates.check, TYPICAL.check, 'give check');
  cmp(p.rates.sacrifice, TYPICAL.sacrifice, 'offer material');
  cmp(p.rates.pawnStorm, TYPICAL.pawnStorm, 'storm with pawns');
  if (p.castleMove !== null) out.push(`It castles around move ${Math.round(p.castleMove)}, like you.`);
  const gaps = Object.entries(p.phaseGap).sort((a, b) => a[1] - b[1]);
  const weakest = gaps[0];
  if (weakest && weakest[1] < -2) out.push(`Your ${weakest[0]} is your relatively weakest phase (${Math.round(weakest[1])} points below your average), so your mirror slips more there too.`);
  const e = p.errors;
  out.push(`Mistake profile: ${Math.round(e.small * 100)}% small slips, ${Math.round(e.mid * 100)}% mistakes and ${Math.round(e.big * 100)}% blunders per contested move.`);
  const slowest = Object.entries(p.timeShape).sort((a, b) => b[1] - a[1])[0];
  if (slowest && slowest[1] > 1.2) out.push(`You think longest in the ${slowest[0]} — your mirror takes its time there too.`);
  return out;
}
