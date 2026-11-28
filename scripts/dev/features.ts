import { existsSync, readFileSync } from 'node:fs';
import { moveAccuracy } from '../../src/core/winprob';
type G = { cat: string; wr: number; br: number; plies: Array<[number, number, number]> };
const games: G[] = [];
for (let k = 0; k < 4; k++) {
  const f = `calibration-data/human-analysis.shard${k}.jsonl`;
  if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) games.push(JSON.parse(l));
}
type Row = { cat: string; r: number; f: Record<string, number> };
const rows: Row[] = [];
for (const g of games)
  for (const color of [0, 1]) {
    const mine = g.plies.filter((_, i) => i % 2 === color).map(([wb, wa]) => ({ wb, wa, loss: Math.max(0, wb - wa) }));
    const cont = mine.filter((m) => m.wb >= 10 && m.wb <= 90);
    if (mine.length < 10 || cont.length < 8) continue;
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    rows.push({
      cat: g.cat,
      r: color === 0 ? g.wr : g.br,
      f: {
        accAll: mean(mine.map((m) => moveAccuracy(m.loss))),
        accCont: mean(cont.map((m) => moveAccuracy(m.loss))),
        logLossCont: -Math.log(mean(cont.map((m) => m.loss)) + 1),
        sqrtLossCont: -Math.sqrt(mean(cont.map((m) => m.loss))),
        blunderCont: -cont.filter((m) => m.loss >= 20).length / cont.length,
        errCont: -cont.filter((m) => m.loss >= 10).length / cont.length,
        goodShare: cont.filter((m) => m.loss < 2).length / cont.length,
      },
    });
  }
for (const cat of ['bullet', 'blitz', 'rapid']) {
  const d = rows.filter((x) => x.cat === cat);
  const out: string[] = [];
  for (const k of Object.keys(d[0]!.f)) {
    const xs = d.map((x) => (x.r - 1500) / 1000);
    const ys = d.map((x) => x.f[k]!);
    const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
    const b = xs.reduce((s, x, i) => s + (x - mx) * (ys[i]! - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    const res = Math.sqrt(ys.reduce((s, y, i) => s + (y - (my + b * (xs[i]! - mx))) ** 2, 0) / ys.length);
    const corr = (b * Math.sqrt(xs.reduce((s, x) => s + (x - mx) ** 2, 0) / xs.length)) / Math.sqrt(ys.reduce((s, y) => s + (y - my) ** 2, 0) / ys.length);
    out.push(`${k}: r=${corr.toFixed(3)} 1-game SE=${Math.round((res / Math.abs(b)) * 1000)}`);
  }
  console.log(`${cat} n=${d.length}\n  ${out.join('\n  ')}`);
}
