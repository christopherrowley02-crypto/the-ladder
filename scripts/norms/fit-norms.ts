/**
 * Fit the skill norms (src/data/skillNorms.json) and write SKILLS.md.
 * For every skill: least squares E[value] = c0 + c1·x + offset[cat] over all observations
 * from the human sample (x = (rating − 1500)/1000; blitz is the reference category).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { computePhases } from '../../src/analysis/phases';
import { identifyOpening, loadOpenings } from '../../src/analysis/openings';
import { observe, SKILL_INFO, SKILL_ORDER, type SkillGameInput, type SkillId, type SkillNorm, type SkillNorms, type SkillPly } from '../../src/profile/skills';

interface Rec {
  cat: 'bullet' | 'blitz' | 'rapid';
  tc: string;
  wr: number;
  br: number;
  result: number;
  clocks: number[];
  moves: string;
  plies: Array<[number, number, number, number, number]>;
}

/**
 * A skill is scored if its value rises with rating and 40 typical games give an SE of at
 * most MAX_SE on their own: beyond that, partial pooling would keep it pinned to your
 * overall rating (the app pools every skill toward it with a ±250 prior).
 */
const MAX_SE = 1000;

await loadOpenings();
const recs: Rec[] = [];
for (let k = 0; k < 16; k++) {
  const f = `calibration-data/norms.shard${k}.jsonl`;
  if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) recs.push(JSON.parse(l) as Rec);
}
console.log(`human games: ${recs.length}`);

const data: Partial<Record<SkillId, Array<{ v: number; x: number; cat: Rec['cat'] }>>> = {};
for (const g of recs) {
  const uci = g.moves.split(' ');
  const c = new Chess();
  const fens: string[] = [];
  for (const u of uci) {
    fens.push(c.fen());
    c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  }
  const opening = identifyOpening(uci);
  const phases = computePhases(fens, opening?.lastBookPly ?? -1);
  const [base, inc] = g.tc.split('+').map(Number) as [number, number];
  for (const color of [0, 1] as const) {
    const plies: SkillPly[] = g.plies.map(([wb, wa, best, secondLoss, sh], i) => {
      const mine = i % 2 === color;
      const prev = i >= 2 ? g.clocks[i - 2]! * 10 : base * 1000;
      const after = (g.clocks[i] ?? 0) * 10;
      return {
        mine,
        winBefore: wb,
        loss: Math.max(0, wb - wa),
        secondLoss,
        isBest: best === 1,
        shallowAgree: sh === -1 ? null : sh === 1,
        phase: phases[i] ?? 'middlegame',
        timeMs: Math.max(0, prev + inc * 1000 - after),
        clockBeforeMs: prev,
        ply: i,
      };
    });
    const ownBook = opening ? plies.filter((p, i) => p.mine && i <= opening.lastBookPly).length : null;
    const input: SkillGameInput = { cat: g.cat, baseMs: base * 1000, score: color === 0 ? g.result : 1 - g.result, ownBookMoves: ownBook, plies };
    const rating = color === 0 ? g.wr : g.br;
    for (const [k, vs] of Object.entries(observe(input)) as Array<[SkillId, number[]]>) for (const v of vs) (data[k] ??= []).push({ v, x: (rating - 1500) / 1000, cat: g.cat });
  }
}

/** Solve the normal equations for [c0, c1, dBullet, dRapid]. */
function fit(rows: Array<{ v: number; x: number; cat: Rec['cat'] }>) {
  const A = Array.from({ length: 4 }, () => new Array(4).fill(0) as number[]);
  const b = new Array(4).fill(0) as number[];
  for (const r of rows) {
    const f = [1, r.x, r.cat === 'bullet' ? 1 : 0, r.cat === 'rapid' ? 1 : 0];
    for (let i = 0; i < 4; i++) {
      b[i]! += f[i]! * r.v;
      for (let j = 0; j < 4; j++) A[i]![j]! += f[i]! * f[j]!;
    }
  }
  // Gaussian elimination (tiny system).
  const n = 4;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r]![i]!) > Math.abs(A[p]![i]!)) p = r;
    [A[i], A[p]] = [A[p]!, A[i]!];
    [b[i], b[p]] = [b[p]!, b[i]!];
    if (Math.abs(A[i]![i]!) < 1e-12) continue;
    for (let r = i + 1; r < n; r++) {
      const m = A[r]![i]! / A[i]![i]!;
      for (let c = i; c < n; c++) A[r]![c]! -= m * A[i]![c]!;
      b[r]! -= m * b[i]!;
    }
  }
  const x = new Array(n).fill(0) as number[];
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i]!;
    for (let c = i + 1; c < n; c++) s -= A[i]![c]! * x[c]!;
    x[i] = Math.abs(A[i]![i]!) < 1e-12 ? 0 : s / A[i]![i]!;
  }
  const pred = (r: (typeof rows)[number]) => x[0]! + x[1]! * r.x + (r.cat === 'bullet' ? x[2]! : 0) + (r.cat === 'rapid' ? x[3]! : 0);
  const sigma = Math.sqrt(rows.reduce((s, r) => s + (r.v - pred(r)) ** 2, 0) / Math.max(1, rows.length - 4));
  const mx = rows.reduce((s, r) => s + r.x, 0) / rows.length;
  const my = rows.reduce((s, r) => s + r.v, 0) / rows.length;
  const sx = Math.sqrt(rows.reduce((s, r) => s + (r.x - mx) ** 2, 0) / rows.length);
  const sy = Math.sqrt(rows.reduce((s, r) => s + (r.v - my) ** 2, 0) / rows.length);
  return { c0: x[0]!, c1: x[1]!, dBullet: x[2]!, dRapid: x[3]!, sigma, corr: (x[1]! * sx) / (sy || 1) };
}

const out: SkillNorms = { generatedAt: new Date().toISOString(), source: `scripts/norms on ${recs.length} rated Lichess games (bullet/blitz/rapid), analysed like your games`, norms: {} };
const lines = [
  '# Skill norms',
  '',
  `Generated ${new Date().toISOString()} by \`scripts/norms/fit-norms.ts\` from ${recs.length} rated Lichess games (stratified by rating and time control), analysed with the app’s STANDARD analysis plus its depth-2 "quick look" pass.`,
  '',
  'Each skill is a quantity measured on your own analysed games. For each one we fit `E[value] = c0 + c1·(rating − 1500)/1000 + offset[time control]` on the human sample and invert it: your score says which rating typically produces your value, mapped onto 1–100 by `(rating − 400) / 24` (Lichess 1600 ≈ 50, 2800 ≈ 100). Time-control offsets mean a bullet game is compared with bullet players.',
  '',
  '| Skill | What it measures | Observations | Per game | Slope per 1000 pts | Bullet / rapid offset | Signal (r) | ± after 40 games | Scored? |',
  '|---|---|---|---|---|---|---|---|---|',
];
for (const id of SKILL_ORDER) {
  const rows = data[id] ?? [];
  if (rows.length < 50) {
    lines.push(`| ${SKILL_INFO[id].label} | ${SKILL_INFO[id].what} | ${rows.length} | — | — | — | — | — | no: not enough data |`);
    continue;
  }
  const f = fit(rows);
  const xs = rows.map((r) => 1500 + 1000 * r.x);
  // Precision rule: score a skill only if ~40 typical games pin it to within ±MAX_SE rating points.
  const perGame = rows.length / (2 * recs.length);
  const se40 = f.c1 > 0 ? (1.5 * f.sigma * 1000) / Math.sqrt(Math.max(1, perGame * 40)) / f.c1 : Infinity;
  const scored = f.c1 > 0 && se40 <= MAX_SE;
  const norm: SkillNorm = { c0: f.c0, c1: f.c1, offset: { blitz: 0, bullet: f.dBullet, rapid: f.dRapid }, sigma: f.sigma, n: rows.length, range: [Math.round(Math.min(...xs)), Math.round(Math.max(...xs))] };
  if (scored) out.norms[id] = norm;
  const why = f.c1 <= 0 ? 'no: no positive link to rating' : scored ? 'yes' : 'no: too imprecise';
  lines.push(`| ${SKILL_INFO[id].label} | ${SKILL_INFO[id].what} | ${rows.length} | ${perGame.toFixed(1)} | ${f.c1.toFixed(3)} | ${f.dBullet.toFixed(3)} / ${f.dRapid.toFixed(3)} | ${f.corr.toFixed(2)} | ${Number.isFinite(se40) ? `±${Math.round(se40)}` : '—'} | ${why} |`);
}
lines.push('');
lines.push(`**Which skills are scored.** A skill is scored if its value rises with rating in the human sample and about 40 typical games would pin it, on their own evidence, to within ±${MAX_SE} rating points. "Per game" is how many observations one player-game yields on average; "± after 40 games" is that skill's own precision.`);
lines.push('');
lines.push('**Partial pooling.** Single skills are noisy (see the ± column), so the app does not report the raw inversion. Each skill starts at your overall rating, with a ±250-point prior (an assumption about how far one skill typically sits from a player\u2019s overall level), and moves away from it as that skill\u2019s own evidence accumulates. The score shown is the combined estimate, with its ±; the app says when a score still comes mostly from your overall rating. Precise skills (opening, middlegame, blunder avoidance) move quickly; noisy ones move slowly.');
lines.push('');
lines.push('**Definitions tried and dropped** because they showed no positive link to rating in this sample: *share of moves played out of time trouble* (stronger players spend their clock and get low more often), *extra time spent on critical moves* relative to your usual pace, and *saving lost games* (at low ratings the opponent often gives the win back, so it measures the opponent as much as you). Time is measured instead as accuracy under time pressure, and defence as accuracy when worse. Calculation speed was first measured on only-move positions, which are too rare (under 2 per game) to be useful; it is now accuracy on your faster-than-usual moves.');
lines.push('');
lines.push('**Opening variety** is a style dial, not a skill: the normalised entropy of your first two moves as each colour across recent games (100 = you rarely repeat yourself).');
lines.push('');
lines.push('Small per-observation correlations are normal: one move says little about a player. Scores pool many moves and games, and each shows ± its uncertainty (with a 1.5× allowance for moves within a game being correlated). Skills marked "needs more games" have fewer observations than their minimum.');
writeFileSync('src/data/skillNorms.json', JSON.stringify(out, null, 2) + '\n');
writeFileSync('SKILLS.md', lines.join('\n') + '\n');
console.log(lines.slice(6).join('\n'));
