import { existsSync, readFileSync } from 'node:fs';
import { moveAccuracy } from '../../src/core/winprob';
import { ROSTER } from '../../src/bots/roster';
import { initialSkill } from '../../src/bots/params';
type P = Array<[number, number, number]>;
function prof(plies: P, color: number) {
  const mine = plies.filter((_, i) => i % 2 === color).map(([wb, wa]) => ({ wb, loss: Math.max(0, wb - wa) })).filter((m) => m.wb >= 10 && m.wb <= 90);
  return mine;
}
function summarize(ms: Array<{ loss: number }>) {
  const n = ms.length || 1;
  return {
    acc: ms.reduce((s, m) => s + moveAccuracy(m.loss), 0) / n,
    small: ms.filter((m) => m.loss >= 2 && m.loss < 10).length / n,
    mid: ms.filter((m) => m.loss >= 10 && m.loss < 20).length / n,
    big: ms.filter((m) => m.loss >= 20).length / n,
    mean: ms.reduce((s, m) => s + m.loss, 0) / n,
  };
}
const fmt = (x: ReturnType<typeof summarize>) => `acc ${x.acc.toFixed(1)}  small(2-10) ${(x.small * 100).toFixed(1)}%  mid(10-20) ${(x.mid * 100).toFixed(1)}%  big(20+) ${(x.big * 100).toFixed(1)}%  meanLoss ${x.mean.toFixed(2)}`;
const humans: Record<string, Array<{ loss: number }>> = {};
for (let k = 0; k < 4; k++) {
  const f = `calibration-data/human-analysis.shard${k}.jsonl`;
  if (!existsSync(f)) continue;
  for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) {
    const g = JSON.parse(l) as { cat: string; wr: number; br: number; plies: P };
    if (g.cat !== 'blitz') continue;
    for (const c of [0, 1]) {
      const r = c ? g.br : g.wr;
      const bin = Math.floor(r / 300) * 300;
      (humans[bin] ??= []).push(...prof(g.plies, c));
    }
  }
}
console.log('HUMANS (blitz, contested moves):');
for (const k of Object.keys(humans).sort((a, b) => +a - +b)) console.log(`  ${k}-${+k + 299}: ${fmt(summarize(humans[k]!))}  n=${humans[k]!.length}`);
const bots: Record<string, Array<{ loss: number }>> = {};
for (let k = 0; k < 4; k++) {
  const f = `calibration-data/bot-analysis.shard${k}.jsonl`;
  if (!existsSync(f)) continue;
  for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) {
    const g = JSON.parse(l) as { white: string; black: string; plies: P };
    (bots[g.white] ??= []).push(...prof(g.plies, 0));
    (bots[g.black] ??= []).push(...prof(g.plies, 1));
  }
}
console.log('BOTS (skill = initial):');
for (const b of ROSTER) if (bots[b.id]) console.log(`  ${b.id.padEnd(10)} s=${initialSkill(b.designRating).toFixed(2)}: ${fmt(summarize(bots[b.id]!))}  n=${bots[b.id]!.length}`);
