/**
 * `npm run calibrate` — full calibration pipeline (see PLAN.md R2 and CALIBRATION.md).
 *
 *   1. analyse the human sample   (scripts/analyze-human.ts, needs calibration-data/human-games.json
 *                                  from `npx tsx scripts/fetch-human.ts`)
 *   2. bot gauntlet               (scripts/cal/gauntlet.ts)
 *   3. analyse bot games          (scripts/cal/analyzeBots.ts)
 *   4. fit + report               (scripts/cal/fit.ts)
 *
 * Every step is resumable. Options: --shards N (default: CPU count), --games N per
 * adjacent pair (default 30), --anchor N games per Stockfish level (default 6),
 * --per-bot N analysed games per bot (default 14), --fit-only.
 */
import { spawnSync } from 'node:child_process';
import { cpus } from 'node:os';
import { existsSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k: string, d: string) => (args.includes(k) ? args[args.indexOf(k) + 1]! : d);
const shards = opt('--shards', String(cpus().length));
const run = (cmd: string[]) => {
  console.log(`\n$ ${cmd.join(' ')}`);
  const r = spawnSync('npx', cmd, { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

if (!args.includes('--fit-only')) {
  if (!existsSync('calibration-data/human-games.json')) {
    console.error('No human sample. Run: npx tsx scripts/fetch-human.ts (and optionally --crawl <cat>) first.');
    process.exit(1);
  }
  run(['tsx', 'scripts/run-sharded.ts', 'scripts/analyze-human.ts', shards]);
  run(['tsx', 'scripts/run-sharded.ts', 'scripts/cal/gauntlet.ts', shards, '--games', opt('--games', '30'), '--anchor', opt('--anchor', '6')]);
  run(['tsx', 'scripts/run-sharded.ts', 'scripts/cal/analyzeBots.ts', shards, '--per-bot', opt('--per-bot', '14')]);
}
run(['tsx', 'scripts/cal/fit.ts']);
