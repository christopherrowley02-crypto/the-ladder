import { createNodeEngine } from '../../src/engine/nodeTransport';
import { analyzeGame } from '../../src/analysis/analyzeGame';
import { makeGame } from '../../src/analysis/testUtil';
const eng = await createNodeEngine({ Hash: 32 });
const games: Array<[string, 'w' | 'b', '1-0' | '0-1' | '1/2-1/2']> = [
  ['e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#', 'w', '0-1'],
  ['d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8', 'w', '0-1'],
  ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 h4 e5 Nf3 Be7 Bc4 O-O Ng5 h6 Nxf7 Rxf7 Bxf7+ Kxf7', 'b', '1/2-1/2'],
];
for (const [s, c, r] of games) {
  const t0 = Date.now();
  const a = await analyzeGame(eng, makeGame(s, c, r), { preset: 'standard' });
  console.log(`\n=== ${s.slice(0, 40)}… (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  console.log('opening:', a.opening?.eco, a.opening?.name, 'left', a.opening?.leftTheoryPly, a.opening?.leftBy);
  console.log('moves:', a.moves.map((m) => `${m.san}${m.cls === 'best' || m.cls === 'good' || m.cls === 'book' ? '' : `[${m.cls} -${m.loss.toFixed(0)}]`}`).join(' '));
  console.log('accuracy:', a.accuracy);
  console.log('STORY:', a.story);
  for (const k of a.critical) console.log(`  CRIT ply ${k.ply} ${k.playedSan} (${k.cls}): ${k.why}`);
}
eng.terminate();
process.exit(0);
