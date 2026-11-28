// Copies the single-threaded lite Stockfish build (JS + WASM) and its GPL licence
// into public/engine so Vite serves it as a static asset for the Web Worker.
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'stockfish');
const out = join(root, 'public', 'engine');
if (!existsSync(src)) {
  console.warn('[copy-engine] stockfish package not installed yet; skipping');
  process.exit(0);
}
mkdirSync(out, { recursive: true });
for (const f of ['bin/stockfish-19-lite-single.js', 'bin/stockfish-19-lite-single.wasm', 'Copying.txt']) {
  copyFileSync(join(src, f), join(out, f.split('/').pop()));
}
console.log('[copy-engine] engine copied to public/engine');
