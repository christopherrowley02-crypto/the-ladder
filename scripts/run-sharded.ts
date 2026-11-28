/**
 * Run a script in N parallel processes (one Stockfish each), passing --shard k --of N.
 * Usage: npx tsx scripts/run-sharded.ts <script.ts> <N> [args...]
 */
import { spawn } from 'node:child_process';
import { cpus } from 'node:os';

const [script, nArg, ...rest] = process.argv.slice(2);
if (!script) throw new Error('usage: run-sharded <script> <N> [args]');
const n = Number(nArg) || cpus().length;
const procs = Array.from({ length: n }, (_, k) =>
  new Promise<number>((resolve) => {
    const p = spawn('npx', ['tsx', script, '--shard', String(k), '--of', String(n), ...rest], { stdio: ['ignore', 'pipe', 'pipe'] });
    const pre = (buf: Buffer) => buf.toString().split('\n').filter(Boolean).forEach((l) => console.log(`[${k}] ${l}`));
    p.stdout.on('data', pre);
    p.stderr.on('data', pre);
    p.on('exit', (code) => resolve(code ?? 1));
  }),
);
const codes = await Promise.all(procs);
console.log('shards finished with codes', codes.join(','));
process.exit(codes.some((c) => c !== 0) ? 1 : 0);
