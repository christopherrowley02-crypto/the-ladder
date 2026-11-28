import { winPercent } from '../core/winprob';
import { weightedIndex, type Rng } from '../core/rng';
import type { LightFeatures, MoveFeatures } from './features';
import type { Personality } from './personalities';
import type { StrengthParams } from './params';
import type { Phase } from '../analysis/phases';

export interface Candidate {
  uci: string;
  /** Mover-POV centipawns. */
  cp: number;
  /** Mate in N for the mover (negative = mover gets mated). */
  mate?: number;
  win: number;
  /** Win%-points lost vs the best candidate. */
  loss: number;
  f: MoveFeatures;
  source: 'engine' | 'probe';
}

export function makeCandidates(lines: Array<{ uci: string; cp: number; mate?: number }>, feats: Map<string, MoveFeatures>, source: Candidate['source'], bestWin?: number): Candidate[] {
  const out: Candidate[] = [];
  for (const l of lines) {
    const f = feats.get(l.uci);
    if (!f) continue;
    const c: Candidate = { uci: l.uci, cp: l.cp, win: winPercent(l.cp), loss: 0, f, source };
    if (l.mate !== undefined) c.mate = l.mate;
    out.push(c);
  }
  const top = bestWin ?? Math.max(...out.map((c) => c.win));
  for (const c of out) c.loss = Math.max(0, top - c.win);
  return out;
}

export interface GuardResult {
  forced?: { uci: string; reason: string };
  /** Candidates after filtering out moves the bot "notices" are terrible. */
  pool: Candidate[];
}

/**
 * "Obviousness" guards (spec: no fake blunders). Probabilities come from the strength
 * curve; from ~1800 they are 1, i.e. hard rules.
 */
export function applyGuards(cands: Candidate[], p: StrengthParams, rng: Rng): GuardResult {
  const best = cands[0];
  if (best?.mate === 1 && rng.next() < p.seeMateIn1) return { forced: { uci: best.uci, reason: 'mate in 1' }, pool: cands };
  let pool = cands;
  // Avoid moves that allow mate in 1, if the bot notices the threat.
  if (rng.next() < p.seeMateThreat) {
    const safe = pool.filter((c) => !(c.mate !== undefined && c.mate < 0 && c.mate >= -1));
    if (safe.length) pool = safe;
  }
  // Take a free piece (≥ minor) when it is also the engine's top move.
  if (best && best.f.capture >= 3 && best.f.exchange >= 3 && best.loss === 0 && rng.next() < p.seeFreePiece)
    return { forced: { uci: best.uci, reason: 'free piece' }, pool };
  // A mate-in-1 the bot didn't see: don't play it by accident through sampling either.
  if (best?.mate === 1) {
    const rest = pool.filter((c) => c.mate !== 1);
    if (rest.length) pool = rest;
  }
  return { pool };
}

export interface BiasContext {
  personality: Personality;
  params: StrengthParams;
  /** Mover-POV centipawns of the best candidate. */
  evalCp: number;
  phase: Phase;
}

/** Utility (win%-points) for sampling: −loss + personality/habit biases (bounded). */
export function utility(c: Candidate, ctx: BiasContext): number {
  let u = -c.loss;
  if (c.loss <= ctx.params.biasWindow) {
    u += ctx.personality.bias(c.f, { evalCp: ctx.evalCp, phase: ctx.phase });
    if (ctx.personality.id === 'trapper' && c.f.materialRisk >= 1) u += 3; // poisoned bait: looks free, isn't
    if (c.f.samePiece) u += ctx.params.habitBias;
  }
  // Repetition: avoid it when better, welcome it when worse.
  if (c.f.repeats) u += ctx.evalCp > 60 ? -6 : ctx.evalCp < -60 ? 4 : 0;
  // Win% saturates in decided positions, so every move looks equal there. Add a small
  // centipawn "progress" term so even weak bots push toward mate/promotion when winning.
  if (winPercent(ctx.evalCp) >= 90) u += Math.max(-10, Math.min(0, (c.cp - ctx.evalCp) / 100));
  return u;
}

export function sample(cands: Candidate[], temperature: number, ctx: BiasContext, rng: Rng): Candidate {
  const us = cands.map((c) => utility(c, ctx));
  const m = Math.max(...us);
  const w = us.map((u) => Math.exp((u - m) / Math.max(0.05, temperature)));
  return cands[weightedIndex(w, rng)]!;
}

/** How tempting a move looks to an inexperienced player (ignores safety). */
export function humanAppeal(f: MoveFeatures | LightFeatures, personality: Personality, ply: number): number {
  const a = personality.appeal;
  let s = 0.3;
  if (f.capture) s += (a.capture ?? 1) * (0.6 + f.capture / 3);
  if (f.check) s += (a.check ?? 1) * 1.2;
  if (f.threats) s += (a.threat ?? 1) * 0.7 * f.threats;
  if (f.developing) s += (a.development ?? 1) * 1.0;
  if (f.centerPawn || f.flankPawn) s += (a.pawn ?? 1) * 0.5;
  if (f.piece === 'q') s += (a.queen ?? 0.5) * (ply < 16 ? 0.8 : 0.4);
  if (f.retreat) s += (a.retreat ?? 0.3) * 0.4;
  if (f.samePiece) s += (a.same ?? 1) * 0.6;
  if (f.castle) s += 0.8;
  if (f.kingWalk) s -= 0.3;
  return Math.max(0.05, s);
}

/** A "non-obvious" best move: quiet or sacrificial, not a simple capture of loose material. */
export function isNonObvious(best: Candidate): boolean {
  if (best.f.capture && best.f.exchange >= 2) return false; // just grabbing something loose
  if (best.mate === 1) return false;
  return best.f.sacrifice || best.f.quiet || (best.f.capture > 0 && best.f.exchange < 0);
}

export type ErrorType = 'blunder' | 'missTactic' | 'drift';

export function pickErrorType(p: StrengthParams, rng: Rng): ErrorType {
  const types: ErrorType[] = ['blunder', 'missTactic', 'drift'];
  return types[weightedIndex([p.errorMix.blunder, p.errorMix.missTactic, p.errorMix.drift], rng)]!;
}

/** "Missed tactic": exclude a non-obvious best move that stands well above the rest. */
export function missTactic(pool: Candidate[], ctx: BiasContext, temperature: number, rng: Rng): Candidate | null {
  const [best, second] = pool;
  if (!best || !second) return null;
  if (second.loss - best.loss < 8 || !isNonObvious(best)) return null;
  const rest = pool.slice(1).filter((c) => c.loss <= ctx.params.maxErrorLoss);
  if (!rest.length) return null;
  return sample(rest, temperature, ctx, rng);
}

/** "Drift": a plausible but inaccurate move, bounded by maxErrorLoss. */
export function drift(pool: Candidate[], ctx: BiasContext, temperature: number, rng: Rng): Candidate | null {
  const options = pool.filter((c, i) => c.loss <= ctx.params.maxErrorLoss && (i > 0 || rng.next() < 0.3));
  if (options.length < 1) return null;
  return sample(options, temperature * 3 + 2, ctx, rng);
}

/**
 * "Blunder": pick among natural-looking moves (already probed by the engine) that
 * actually lose material/eval, within the level's max error size.
 */
export function blunder(probed: Candidate[], ctx: BiasContext, ply: number, rng: Rng): Candidate | null {
  const bad = probed.filter((c) => c.loss >= 8 && c.loss <= ctx.params.maxErrorLoss);
  if (!bad.length) return null;
  const w = bad.map((c) => humanAppeal(c.f, ctx.personality, ply));
  return bad[weightedIndex(w, rng)]!;
}
