import { fitCategory, loadHumanSides } from '../cal/fitHuman';
import { slope, sigmaAt } from '../../src/profile/qualityModel';
const sides = loadHumanSides();
console.log('sides', sides.length);
for (const cat of ['bullet', 'blitz', 'rapid'] as const) {
  for (const f of ['accuracy', 'logLoss'] as const) {
    const r = fitCategory(sides, cat, f);
    if (!r) { console.log(cat, f, 'insufficient'); continue; }
    const per = (rr: number) => (sigmaAt(r.model, rr) / Math.abs(slope(r.model, rr))).toFixed(0);
    console.log(`${cat} ${f}: n=${r.model.n} res=${(r.resolution * 1000).toFixed(2)}/1000pts  1-game SE @1200=${per(1200)} @1800=${per(1800)} @2300=${per(2300)} floor=${r.model.floor.toFixed(0)}`);
    console.log('   bins', r.bins.map((b) => `${b.center}:${b.n}→${b.implied.toFixed(0)}`).join(' '));
  }
}
