/**
 * Calibration gauntlet worker (one shard). Plays bot-vs-bot and bot-vs-UCI_Elo games.
 * Run via: npx tsx scripts/run-sharded.ts scripts/cal/gauntlet.ts 3 --games 40 --anchor 6
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { createNodeEngine } from '../../src/engine/nodeTransport';
import { decideMove } from '../../src/bots/decide';
import { getBot } from '../../src/bots/roster';
import { mulberry32 } from '../../src/core/rng';
import { buildJobs, DATA, iterFile, loadSkills, START } from './common';
import type { EngineClient } from '../../src/engine/EngineClient';

const args = process.argv.slice(2);
const num = (k: string, d: number) => (args.includes(k) ? Number(args[args.indexOf(k) + 1]) : d);
const shard = num('--shard', 0);
const of = num('--of', 1);
const games = num('--games', 40);
const anchor = num('--anchor', 6);
const out = `${DATA}/${iterFile('gauntlet')}.shard${shard}.jsonl`;

// Resume across any previous sharding: a job is done if any shard file has it.
const done = new Set<string>();
for (let k = 0; k < 16; k++) {
  const f = `${DATA}/${iterFile('gauntlet')}.shard${k}.jsonl`;
  if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) done.add((JSON.parse(l) as { id: string }).id);
}
const jobs = buildJobs(games, anchor).filter((_, i) => i % of === shard).filter((j) => !done.has(j.id));
const skills = loadSkills();
console.log(`shard ${shard}: ${jobs.length} games to play`);

// The WASM build can only be instantiated once per Node process, so bots and the
// UCI_Elo anchor share one engine; UCI_LimitStrength is set explicitly on every search.
const engine = await createNodeEngine({ Hash: 16 });
const sf = engine;
const botEngine: EngineClient = Object.create(engine, {
  search: { value: (req: Parameters<EngineClient['search']>[0]) => engine.search({ ...req, options: { UCI_LimitStrength: false, ...req.options } }) },
});

async function move(side: string, moves: string[], rng: ReturnType<typeof mulberry32>): Promise<{ uci: string; evalCp?: number }> {
  if (side.startsWith('sf')) {
    const elo = Number(side.slice(2));
    const r = await sf.search({ fen: START, moves, movetime: 100, options: { UCI_LimitStrength: true, UCI_Elo: elo } });
    return { uci: r.bestmove };
  }
  const bot = getBot(side);
  const d = await decideMove(botEngine, { personality: bot.personality, skill: skills[side]! }, { startFen: START, moves, clockMs: null, baseMs: 0 }, rng);
  return d.evalCp === undefined ? { uci: d.uci } : { uci: d.uci, evalCp: d.evalCp };
}

/**
 * Adjudication (calibration only, to save compute): a decisive eval (≥ 700 cp for the
 * same side, reported by both bots' searches) for 12 consecutive plies is a win; a
 * near-zero eval (|cp| ≤ 25) for 60 consecutive plies after ply 120 is a draw.
 * Bot evals are from their own (budget-limited) searches, so thresholds are generous.
 */
function adjudicate(whiteEvals: Array<number | undefined>, ply: number): number | null {
  const tail = whiteEvals.slice(-12);
  if (tail.length === 12 && tail.every((e) => e !== undefined && e >= 700)) return 1;
  if (tail.length === 12 && tail.every((e) => e !== undefined && e <= -700)) return 0;
  const dtail = whiteEvals.slice(-60);
  if (ply >= 120 && dtail.length === 60 && dtail.every((e) => e !== undefined && Math.abs(e) <= 25)) return 0.5;
  return null;
}

const t0 = Date.now();
let n = 0;
for (const job of jobs) {
  const rng = mulberry32(job.seed);
  await engine.newGame();
  const chess = new Chess();
  const moves: string[] = [];
  let result = 0.5;
  let reason = 'maxplies';
  const whiteEvals: Array<number | undefined> = [];
  while (moves.length < 400) {
    const side = chess.turn() === 'w' ? job.white : job.black;
    const { uci, evalCp } = await move(side, moves, rng);
    whiteEvals.push(evalCp === undefined ? undefined : chess.turn() === 'w' ? evalCp : -evalCp);
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    moves.push(uci);
    const adj = adjudicate(whiteEvals, moves.length);
    if (adj !== null) {
      result = adj;
      reason = 'adjudicated';
      break;
    }
    if (chess.isCheckmate()) {
      result = chess.turn() === 'w' ? 0 : 1;
      reason = 'mate';
      break;
    }
    if (chess.isDraw()) {
      reason = 'draw';
      break;
    }
  }
  appendFileSync(out, JSON.stringify({ id: job.id, white: job.white, black: job.black, result, reason, moves: moves.join(' ') }) + '\n');
  n++;
  if (n % 10 === 0) console.log(`${n}/${jobs.length} (${((Date.now() - t0) / n / 1000).toFixed(1)} s/game)`);
}
engine.terminate();
console.log(`shard ${shard} done: ${n} games`);
process.exit(0);
