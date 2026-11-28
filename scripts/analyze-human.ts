/**
 * Analyse the human sample with the app's canonical STANDARD analysis.
 * Sharded: npx tsx scripts/run-sharded.ts scripts/analyze-human.ts 4
 * Output: calibration-data/human-analysis.shard<k>.jsonl (resumable).
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { createNodeEngine } from '../src/engine/nodeTransport';
import { analyzeCompact } from './lib/compactAnalysis';
import type { HumanGame } from './fetch-human';

const args = process.argv.slice(2);
const shard = Number(args[args.indexOf('--shard') + 1] ?? 0);
const of = Number(args[args.indexOf('--of') + 1] ?? 1);
const out = `calibration-data/human-analysis.shard${shard}.jsonl`;

const games: HumanGame[] = JSON.parse(readFileSync('calibration-data/human-games.json', 'utf8'));
const done = new Set<string>();
if (existsSync(out))
  for (const l of readFileSync(out, 'utf8').split('\n').filter(Boolean)) done.add((JSON.parse(l) as { hash: string }).hash);

// Stratified subsample: at most CAP games per (category, 100-point bin of mean rating),
// preferring games already analysed by any shard. Keeps compute bounded and the rating
// range evenly covered.
const CAP = args.includes('--cap') ? Number(args[args.indexOf('--cap') + 1]) : 25;
const allDone = new Set<string>();
for (let k = 0; k < 16; k++) {
  const f = `calibration-data/human-analysis.shard${k}.jsonl`;
  if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) allDone.add((JSON.parse(l) as { hash: string }).hash);
}
const byBin = new Map<string, HumanGame[]>();
for (const g of games) {
  const key = `${g.cat}:${Math.floor((g.wr + g.br) / 2 / 100)}`;
  (byBin.get(key) ?? byBin.set(key, []).get(key)!).push(g);
}
const selected: HumanGame[] = [];
for (const list of byBin.values()) {
  list.sort((a, b) => Number(allDone.has(b.hash)) - Number(allDone.has(a.hash)) || a.hash.localeCompare(b.hash));
  selected.push(...list.slice(0, CAP));
}
// Shard by hash so shards are stable when the game list grows.
const mine = selected.filter((g) => parseInt(g.hash.slice(0, 8), 16) % of === shard && !allDone.has(g.hash));
console.log(`shard ${shard}/${of}: ${mine.length} to analyse (${done.size} done)`);
const engine = await createNodeEngine({ Hash: 32 });
const t0 = Date.now();
let i = 0;
for (const g of mine) {
  const a = await analyzeCompact(engine, g.moves);
  appendFileSync(out, JSON.stringify({ hash: g.hash, cat: g.cat, tc: g.tc, wr: g.wr, br: g.br, result: g.result, clocks: g.clocks, ...a }) + '\n');
  i++;
  if (i % 20 === 0) console.log(`${i}/${mine.length} games, ${((Date.now() - t0) / i / 1000).toFixed(1)} s/game`);
}
engine.terminate();
console.log(`shard ${shard} done: ${i} games in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(0);
