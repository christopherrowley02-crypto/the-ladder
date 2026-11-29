import { existsSync, readFileSync } from 'node:fs';
import { ROSTER } from '../../src/bots/roster';
import { gameFeature, qualityRating, type QualityModel } from '../../src/profile/qualityModel';
import { sidesOf } from '../cal/compact';
import { initialSkill } from '../../src/bots/params';
const qm = JSON.parse(readFileSync('src/data/qualityModel.json', 'utf8')) as QualityModel;
const it2Skills = JSON.parse(readFileSync('calibration-data/skills.json', 'utf8')) as Record<string, number>;
for (const [label, prefix, skills] of [['it1', 'bot-analysis', Object.fromEntries(ROSTER.map((b) => [b.id, initialSkill(b.designRating)]))], ['it2', 'bot-analysis-it2', it2Skills]] as const) {
  const feats = new Map<string, number[]>();
  for (let k = 0; k < 4; k++) {
    const f = `calibration-data/${prefix}.shard${k}.jsonl`;
    if (!existsSync(f)) continue;
    for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) {
      const g = JSON.parse(l) as { white: string; black: string; plies: Array<[number, number, number]> };
      const s = sidesOf(g.plies);
      for (const [q, id] of [[s.w, g.white], [s.b, g.black]] as const) {
        const v = q && q.n >= 10 ? gameFeature(q, qm.feature) : null;
        if (v !== null) (feats.get(id) ?? feats.set(id, []).get(id)!).push(v);
      }
    }
  }
  const pts = ROSTER.map((b) => ({ b, s: (skills as Record<string, number>)[b.id]!, q: qualityRating(feats.get(b.id) ?? [], 'blitz', qm) })).filter((p) => p.q && p.q.rating > 300 && p.q.rating < 3100);
  const W = pts.reduce((a, p) => a + 1 / p.q!.se ** 2, 0);
  const ms = pts.reduce((a, p) => a + p.s / p.q!.se ** 2, 0) / W, mq = pts.reduce((a, p) => a + p.q!.rating / p.q!.se ** 2, 0) / W;
  const q1 = pts.reduce((a, p) => a + ((p.s - ms) * (p.q!.rating - mq)) / p.q!.se ** 2, 0) / pts.reduce((a, p) => a + (p.s - ms) ** 2 / p.q!.se ** 2, 0);
  const q0 = mq - q1 * ms;
  const byP: Record<string, Array<{ r: number; se: number }>> = {};
  for (const p of pts) (byP[p.b.personality] ??= []).push({ r: p.q!.rating - (q0 + q1 * p.s), se: p.q!.se });
  console.log(`${label}: Q = ${Math.round(q0)} + ${Math.round(q1)}s (${pts.length} bots)`);
  for (const [k, xs] of Object.entries(byP)) {
    const w = xs.map((x) => 1 / x.se ** 2), Wp = w.reduce((a, b) => a + b, 0);
    const m = xs.reduce((a, x, i) => a + w[i]! * x.r, 0) / Wp;
    console.log(`   ${k.padEnd(9)} n=${xs.length} offset ${Math.round(m).toString().padStart(5)} ±${Math.round(1.96 / Math.sqrt(Wp))}`);
  }
}
