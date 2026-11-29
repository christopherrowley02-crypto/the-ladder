/**
 * Re-tune bot skills from a finished calibration iteration so that each bot's *move
 * quality* matches humans at its target rating (the human anchor). Writes
 * calibration-data/skills.json (used by the next iteration) and retune.md (the curve).
 *
 * Method: per-bot quality-implied blitz rating Q (from the human quality model) is fitted
 * as a weighted linear function of skill, Q(s) = q0 + q1·s, using bots whose Q is not at
 * the model's clamps. Each bot's new skill = (target − q0)/q1, nudged by half of its own
 * residual (personality effect, shrunk because per-bot estimates are noisy).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ROSTER } from '../../src/bots/roster';
import { gameFeature, qualityRating, type QualityModel } from '../../src/profile/qualityModel';
import { DATA, ITER, iterFile, loadSkills, targetLichessBlitz } from './common';
import { sidesOf } from './compact';

// --from-curve: set skills straight from this iteration's fitted blitz curve (no per-bot
// residuals), which is what iteration 3 did. Otherwise: per-bot quality re-tune (iteration 2).
if (process.argv.includes('--from-curve')) {
  const c = JSON.parse(readFileSync(`${DATA}/curve-it${ITER}.json`, 'utf8')) as { blitz: { q0: number; q1: number } };
  const out: Record<string, number> = {};
  for (const b of ROSTER) out[b.id] = Math.round(Math.max(0, Math.min(1, (targetLichessBlitz(b.designRating) - c.blitz.q0) / c.blitz.q1)) * 1000) / 1000;
  writeFileSync(`${DATA}/skills.json`, JSON.stringify(out, null, 2) + '\n');
  writeFileSync(`${DATA}/retune.md`, `# Skill re-tune (from iteration ${ITER} curve)\n\nQ(s) = ${Math.round(c.blitz.q0)} + ${Math.round(c.blitz.q1)}·s; skill = (target − q0) / q1.\n\n${ROSTER.map((b) => `- ${b.name}: ${out[b.id]}`).join('\n')}\n`);
  console.log(out);
  process.exit(0);
}
const qm = JSON.parse(readFileSync('src/data/qualityModel.json', 'utf8')) as QualityModel;
const skills = loadSkills();
const feats = new Map<string, number[]>();
for (let k = 0; k < 16; k++) {
  const f = `${DATA}/${iterFile('bot-analysis')}.shard${k}.jsonl`;
  if (!existsSync(f)) continue;
  for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) {
    const g = JSON.parse(l) as { white: string; black: string; plies: Array<[number, number, number]> };
    const s = sidesOf(g.plies);
    for (const [q, id] of [
      [s.w, g.white],
      [s.b, g.black],
    ] as const) {
      const v = q && q.n >= 10 ? gameFeature(q, qm.feature) : null;
      if (v !== null) (feats.get(id) ?? feats.set(id, []).get(id)!).push(v);
    }
  }
}
const pts = ROSTER.map((b) => {
  const q = qualityRating(feats.get(b.id) ?? [], 'blitz', qm);
  return { id: b.id, s: skills[b.id]!, q: q?.rating ?? null, se: q?.se ?? Infinity };
}).filter((p) => p.q !== null && p.q > 300 && p.q < 3100) as Array<{ id: string; s: number; q: number; se: number }>;
const W = pts.reduce((a, p) => a + 1 / p.se ** 2, 0);
const ms = pts.reduce((a, p) => a + p.s / p.se ** 2, 0) / W;
const mq = pts.reduce((a, p) => a + p.q / p.se ** 2, 0) / W;
const q1 = pts.reduce((a, p) => a + ((p.s - ms) * (p.q - mq)) / p.se ** 2, 0) / pts.reduce((a, p) => a + (p.s - ms) ** 2 / p.se ** 2, 0);
const q0 = mq - q1 * ms;
const next: Record<string, number> = {};
const lines = [
  '# Skill re-tune',
  '',
  `Quality-implied blitz rating vs skill (weighted linear fit over ${pts.length} bots): **Q(s) = ${Math.round(q0)} + ${Math.round(q1)}·s**.`,
  '',
  '| Bot | Old skill | Quality-implied | Target | New skill |',
  '|---|---|---|---|---|',
];
for (const b of ROSTER) {
  const p = pts.find((x) => x.id === b.id);
  const target = targetLichessBlitz(b.designRating);
  const resid = p ? p.q - (q0 + q1 * p.s) : 0;
  const s = Math.max(0, Math.min(1, (target - q0 - 0.5 * resid) / q1));
  next[b.id] = Math.round(s * 1000) / 1000;
  lines.push(`| ${b.name} | ${skills[b.id]!.toFixed(3)} | ${p ? Math.round(p.q) : '—'} | ${Math.round(target)} | ${next[b.id]!.toFixed(3)} |`);
}
writeFileSync(`${DATA}/skills.json`, JSON.stringify(next, null, 2) + '\n');
writeFileSync(`${DATA}/retune.md`, lines.join('\n') + '\n');
console.log(lines.join('\n'));
