import { Chess } from 'chess.js';
import type { EngineClient } from '../engine/EngineClient';
import { scoreToCp } from '../engine/uci';
import { computePhases } from '../analysis/phases';
import type { Rng } from '../core/rng';
import { bookMove } from './books';
import { lightFeatures, moveFeatures, positionKey, type LightFeatures, type MoveFeatures } from './features';
import { personality as getPersonality, type Personality, type PersonalityId } from './personalities';
import { strengthParams, type StrengthParams } from './params';
import { applyGuards, blunder, drift, humanAppeal, makeCandidates, missTactic, pickErrorType, sample, type BiasContext, type Candidate } from './choose';
import type { Complexity } from './thinkTime';

/** Optional custom behaviour (used by the "Play vs Yourself" mirror bot). */
export interface CustomBrain {
  personality: Personality;
  /** Opening book replacement; null = out of book. */
  book?: (fen: string, color: 'w' | 'b', ply: number, rng: Rng) => string | null;
  errorMix?: StrengthParams['errorMix'];
}

const personaOf = (brain: BotBrain): Personality => brain.custom?.personality ?? getPersonality(brain.personality);

export interface BotBrain {
  custom?: CustomBrain;
  personality: PersonalityId;
  skill: number;
}

export interface DecideInput {
  startFen: string;
  /** UCI moves played so far from startFen. */
  moves: string[];
  /** Bot's remaining clock and the base time, for time-pressure effects (null = untimed). */
  clockMs: number | null;
  baseMs: number;
}

export interface Decision {
  uci: string;
  reason: string;
  complexity: Complexity;
  /** Engine eval of the position (mover POV, cp) when a search was run. */
  evalCp?: number;
  phase?: 'opening' | 'middlegame' | 'endgame';
}

/** Phase-adjusted parameters: personality modifiers and time pressure. */
export function effectiveParams(brain: BotBrain, phase: ReturnType<typeof computePhases>[number], clockMs: number | null, baseMs: number): StrengthParams {
  const p = { ...strengthParams(brain.skill) };
  const pers = personaOf(brain);
  if (brain.custom?.errorMix) p.errorMix = brain.custom.errorMix;
  p.temperature *= pers.phaseTemp[phase] ?? 1;
  p.nodes = Math.round(p.nodes * (pers.phaseNodes[phase] ?? 1));
  p.errorRate *= pers.phaseErr[phase] ?? 1;
  if (clockMs !== null && baseMs > 0) {
    const pressure = clockMs < 10_000 ? 1 : clockMs < Math.min(30_000, baseMs * 0.2) ? 0.5 : 0;
    p.errorRate *= 1 + 1.8 * pressure;
    p.temperature *= 1 + pressure;
    p.nodes = Math.round(p.nodes * (1 - 0.5 * pressure));
  }
  return p;
}

/**
 * Choose the bot's move. Pure orchestration over the engine: book → MultiPV search →
 * obviousness guards → possible human error → personality-weighted sampling.
 */
export async function decideMove(engine: EngineClient, brain: BotBrain, input: DecideInput, rng: Rng): Promise<Decision> {
  const d = await decideInner(engine, brain, input, rng);
  return { ...d, phase: phaseAt(input) };
}

/** Game phase of the position to move in (for time habits). */
function phaseAt(input: DecideInput): NonNullable<Decision['phase']> {
  const c = new Chess(input.startFen);
  const fens: string[] = [];
  for (const m of input.moves) {
    fens.push(c.fen());
    c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  }
  fens.push(c.fen());
  return computePhases(fens).at(-1) ?? 'middlegame';
}

async function decideInner(engine: EngineClient, brain: BotBrain, input: DecideInput, rng: Rng): Promise<Decision> {
  const chess = new Chess(input.startFen);
  const seen = new Set<string>([positionKey(chess.fen())]);
  const fensBefore: string[] = [];
  for (const m of input.moves) {
    fensBefore.push(chess.fen());
    chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    seen.add(positionKey(chess.fen()));
  }
  const fen = chess.fen();
  const ply = input.moves.length + (input.startFen.split(' ')[1] === 'b' ? 1 : 0);
  const color = chess.turn();
  const legal = chess.moves({ verbose: true });
  if (legal.length === 1) return { uci: legal[0]!.lan, reason: 'only move', complexity: 'forced' };

  const phase = computePhases([...fensBefore, fen]).at(-1) ?? 'middlegame';
  const pers = personaOf(brain);
  const p = effectiveParams(brain, phase, input.clockMs, input.baseMs);

  // 1. Opening book.
  const book = brain.custom ? (brain.custom.book?.(fen, color, ply, rng) ?? null) : bookMove(fen, brain.personality, color, ply, p.bookPlies, p.bookExit, rng);
  if (book) return { uci: book, reason: 'book', complexity: 'book' };

  // 2. Engine candidates.
  const res = await engine.search({ fen: input.startFen, moves: input.moves, nodes: p.nodes, multipv: Math.min(p.multipv, legal.length) });
  const lastOwn = input.moves.length >= 2 ? input.moves[input.moves.length - 2] : undefined;
  const fctx = { seen, ply, ...(lastOwn ? { lastOwnMove: lastOwn } : {}) };
  const featMap = new Map<string, MoveFeatures>();
  for (const l of res.lines) {
    const mv = legal.find((m) => m.lan === l.pv[0]);
    if (mv) featMap.set(mv.lan, moveFeatures(fen, mv, fctx));
  }
  const lines = res.lines.filter((l) => l.pv[0]).map((l) => ({ uci: l.pv[0]!, cp: scoreToCp(l.score), ...(l.score.type === 'mate' ? { mate: l.score.value } : {}) }));
  const cands = makeCandidates(lines, featMap, 'engine');
  if (!cands.length) return { uci: res.bestmove, reason: 'engine fallback', complexity: 1 };
  const evalCp = cands[0]!.cp;
  const bias: BiasContext = { personality: pers, params: p, evalCp, phase };

  const complexity = estimateComplexity(cands, legal.length, chess.inCheck(), phase);

  // 3. Guards.
  const g = applyGuards(cands, p, rng);
  if (g.forced) return { uci: g.forced.uci, reason: g.forced.reason, complexity: 'obvious', evalCp };
  const pool = g.pool;

  // 4. Human error event.
  if (rng.next() < p.errorRate) {
    const type = pickErrorType(p, rng);
    let pick: Candidate | null = null;
    if (type === 'blunder') pick = await probeBlunder(engine, input, fen, ply, fctx, cands, bias, p, rng);
    else if (type === 'missTactic') pick = missTactic(pool, bias, p.temperature, rng);
    else pick = drift(pool, bias, p.temperature, rng);
    if (pick) return { uci: pick.uci, reason: `error:${type} (-${pick.loss.toFixed(0)}%)`, complexity, evalCp };
  }

  // 5. Normal weighted sampling.
  const choice = sample(pool, p.temperature, bias, rng);
  return { uci: choice.uci, reason: choice === cands[0] ? 'top' : `sampled (-${choice.loss.toFixed(1)}%)`, complexity, evalCp };
}

/** Evaluate a few natural-looking moves outside the engine's list and pick a real error. */
async function probeBlunder(
  engine: EngineClient,
  input: DecideInput,
  fen: string,
  ply: number,
  fctx: Parameters<typeof moveFeatures>[2],
  cands: Candidate[],
  bias: BiasContext,
  p: StrengthParams,
  rng: Rng,
): Promise<Candidate | null> {
  const known = new Set(cands.map((c) => c.uci));
  const all = lightFeatures(fen, fctx).filter((f) => !known.has(f.move.lan));
  if (!all.length) return null;
  // Sample up to 4 tempting moves by appeal (no safety check: that's the point).
  const pool = [...all];
  const chosenLight: LightFeatures[] = [];
  while (chosenLight.length < 4 && pool.length) {
    const w = pool.map((f) => humanAppeal(f, bias.personality, ply));
    const total = w.reduce((a, b) => a + b, 0);
    let r = rng.next() * total;
    let idx = 0;
    for (; idx < w.length - 1; idx++) {
      r -= w[idx]!;
      if (r <= 0) break;
    }
    chosenLight.push(pool.splice(idx, 1)[0]!);
  }
  const chosen: MoveFeatures[] = chosenLight.map((l) => moveFeatures(fen, l.move, fctx));
  const res = await engine.search({
    fen: input.startFen,
    moves: input.moves,
    nodes: Math.max(3000, Math.round(p.nodes / 3)),
    multipv: chosen.length,
    searchmoves: chosen.map((f) => f.uci),
  });
  const fm = new Map(chosen.map((f) => [f.uci, f]));
  const lines = res.lines.filter((l) => l.pv[0]).map((l) => ({ uci: l.pv[0]!, cp: scoreToCp(l.score), ...(l.score.type === 'mate' ? { mate: l.score.value } : {}) }));
  const probed = makeCandidates(lines, fm, 'probe', cands[0]!.win);
  // Even when blundering, a bot that "sees" mate threats doesn't walk into mate in 1.
  const safe = rng.next() < p.seeMateThreat ? probed.filter((c) => !(c.mate !== undefined && c.mate < 0 && c.mate >= -1)) : probed;
  return blunder(safe, bias, ply, rng);
}

function estimateComplexity(cands: Candidate[], nLegal: number, inCheck: boolean, phase: string): Complexity {
  if (nLegal === 1) return 'forced';
  const [best, second] = cands;
  if (best && second && second.loss >= 20 && (best.f.capture > 0 || inCheck)) return 'obvious';
  const near = cands.filter((c) => c.loss < 5).length;
  let c = 0.65 + 0.16 * Math.min(5, near);
  if (inCheck) c -= 0.25;
  if (phase === 'opening') c -= 0.15;
  if (best && Math.abs(best.cp) > 400) c -= 0.2;
  return Math.max(0.3, c);
}
