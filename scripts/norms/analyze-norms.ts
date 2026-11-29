/**
 * Extended analysis of a stratified human subsample for the skill norms (1–100 skill
 * scores). Per ply: [winBefore, winAfter, isBest, secondLoss, shallowAgree(1/0/-1)].
 * Same STANDARD analysis as the app, plus the app's shallow pass.
 * Run: npx tsx scripts/run-sharded.ts scripts/norms/analyze-norms.ts 4 [--cap 10]
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { createNodeEngine } from '../../src/engine/nodeTransport';
import { ANALYSIS_BUDGET, evaluateGame, moveEvals, shallowBestMoves } from '../../src/analysis/engineEval';
import { winPercent } from '../../src/core/winprob';
import type { HumanGame } from '../fetch-human';

const args = process.argv.slice(2);
const num = (k: string, d: number) => (args.includes(k) ? Number(args[args.indexOf(k) + 1]) : d);
const shard = num('--shard', 0);
const of = num('--of', 1);
const CAP = num('--cap', 10);
const out = `calibration-data/norms.shard${shard}.jsonl`;
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const games: HumanGame[] = JSON.parse(readFileSync('calibration-data/human-games.json', 'utf8'));
const done = new Set<string>();
for (let k = 0; k < 16; k++) {
  const f = `calibration-data/norms.shard${k}.jsonl`;
  if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) done.add((JSON.parse(l) as { hash: string }).hash);
}
const bins = new Map<string, HumanGame[]>();
for (const g of games) {
  const key = `${g.cat}:${Math.floor((g.wr + g.br) / 2 / 100)}`;
  (bins.get(key) ?? bins.set(key, []).get(key)!).push(g);
}
const selected: HumanGame[] = [];
for (const list of bins.values()) selected.push(...[...list].sort((a, b) => a.hash.localeCompare(b.hash)).slice(0, CAP));
const mine = selected.filter((g) => parseInt(g.hash.slice(0, 8), 16) % of === shard && !done.has(g.hash));
console.log(`shard ${shard}: ${mine.length} games`);
const engine = await createNodeEngine({ Hash: 32 });
let n = 0;
for (const g of mine) {
  const uci = g.moves.split(' ').filter(Boolean);
  const evals = await evaluateGame(engine, START, uci, ANALYSIS_BUDGET.standard);
  const shallow = await shallowBestMoves(engine, START, uci);
  const me = moveEvals(evals, uci, 'w');
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const plies = me.map((m, i) => {
    const second = evals[i]!.lines[1];
    const secondLoss = second ? Math.max(0, m.winBefore - winPercent(second.cp)) : 100;
    const sh = shallow[i];
    return [r2(m.winBefore), r2(m.winAfter), m.isBest ? 1 : 0, r2(secondLoss), sh ? (sh === m.bestUci ? 1 : 0) : -1];
  });
  appendFileSync(out, JSON.stringify({ hash: g.hash, cat: g.cat, tc: g.tc, wr: g.wr, br: g.br, result: g.result, clocks: g.clocks, moves: g.moves, plies }) + '\n');
  if (++n % 10 === 0) console.log(`${n}/${mine.length}`);
}
engine.terminate();
process.exit(0);
