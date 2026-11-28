import { Chess } from 'chess.js';
import { createNodeEngine } from '../../src/engine/nodeTransport';
import { decideMove } from '../../src/bots/decide';
import { allMoveFeatures, moveFeatures } from '../../src/bots/features';
import { mulberry32 } from '../../src/core/rng';
const fen = 'r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 10';
const eng = await createNodeEngine();
const c = new Chess(fen);
const mv = c.moves({ verbose: true });
let t = performance.now();
for (let i = 0; i < 50; i++) moveFeatures(fen, mv[i % mv.length]!, { ply: 20 });
console.log('moveFeatures ms each', ((performance.now() - t) / 50).toFixed(2));
t = performance.now();
allMoveFeatures(fen, { ply: 20 });
console.log('allMoveFeatures ms', (performance.now() - t).toFixed(1), 'for', mv.length, 'moves');
for (const skill of [0, 0.5, 1]) {
  const rng = mulberry32(1);
  t = performance.now();
  let eng_ms = 0;
  for (let i = 0; i < 20; i++) {
    const t1 = performance.now();
    await eng.search({ fen, nodes: Math.round(2000 * Math.pow(60, skill)), multipv: skill < 0.5 ? 8 : 6 });
    eng_ms += performance.now() - t1;
  }
  const t2 = performance.now();
  for (let i = 0; i < 20; i++) await decideMove(eng, { personality: 'balanced', skill }, { startFen: fen, moves: [], clockMs: null, baseMs: 0 }, rng);
  console.log(`skill ${skill}: engine-only ${(eng_ms / 20).toFixed(0)} ms, decideMove ${((performance.now() - t2) / 20).toFixed(0)} ms`);
}
eng.terminate();
process.exit(0);
