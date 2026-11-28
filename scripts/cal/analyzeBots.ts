/**
 * Analyse a deterministic subset of bot-vs-bot gauntlet games with the STANDARD analysis,
 * so bot move quality can be compared with the human sample.
 * Run via: npx tsx scripts/run-sharded.ts scripts/cal/analyzeBots.ts 4 --per-bot 14
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { createNodeEngine } from '../../src/engine/nodeTransport';
import { analyzeCompact } from '../lib/compactAnalysis';
import { DATA, iterFile } from './common';
import { ROSTER } from '../../src/bots/roster';

const args = process.argv.slice(2);
const num = (k: string, d: number) => (args.includes(k) ? Number(args[args.indexOf(k) + 1]) : d);
const shard = num('--shard', 0);
const of = num('--of', 1);
const perBot = num('--per-bot', 14);
const out = `${DATA}/${iterFile('bot-analysis')}.shard${shard}.jsonl`;

interface G {
  id: string;
  white: string;
  black: string;
  result: number;
  moves: string;
}
export function loadGauntlet(): G[] {
  const games: G[] = [];
  for (let k = 0; k < 16; k++) {
    const f = `${DATA}/${iterFile('gauntlet')}.shard${k}.jsonl`;
    if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) games.push(JSON.parse(l) as G);
  }
  return games;
}

const done = new Set<string>();
for (let k = 0; k < 16; k++) {
  const f = `${DATA}/${iterFile('bot-analysis')}.shard${k}.jsonl`;
  if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) done.add((JSON.parse(l) as { id: string }).id);
}
// Select bot-vs-bot games so each bot appears in ≥ perBot analysed games (adjacent pairs first).
const games = loadGauntlet()
  .filter((g) => !g.white.startsWith('sf') && !g.black.startsWith('sf'))
  .sort((a, b) => a.id.localeCompare(b.id));
const count = new Map<string, number>();
for (const g of games) if (done.has(g.id)) for (const p of [g.white, g.black]) count.set(p, (count.get(p) ?? 0) + 1);
const idx = (id: string) => ROSTER.findIndex((b) => b.id === id);
const chosen: G[] = [];
for (const g of [...games].sort((a, b) => Math.abs(idx(a.white) - idx(a.black)) - Math.abs(idx(b.white) - idx(b.black)) || a.id.localeCompare(b.id))) {
  if (done.has(g.id)) continue;
  if ((count.get(g.white) ?? 0) >= perBot && (count.get(g.black) ?? 0) >= perBot) continue;
  chosen.push(g);
  for (const p of [g.white, g.black]) count.set(p, (count.get(p) ?? 0) + 1);
}
const mine = chosen.filter((_, i) => i % of === shard);
console.log(`shard ${shard}: ${mine.length} bot games to analyse`);
const engine = await createNodeEngine({ Hash: 32 });
let n = 0;
for (const g of mine) {
  const a = await analyzeCompact(engine, g.moves);
  appendFileSync(out, JSON.stringify({ id: g.id, white: g.white, black: g.black, result: g.result, ...a }) + '\n');
  if (++n % 10 === 0) console.log(`${n}/${mine.length}`);
}
engine.terminate();
process.exit(0);
