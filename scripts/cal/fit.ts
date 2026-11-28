/**
 * Calibration fit. Reads calibration-data/*.jsonl and writes:
 *   src/data/qualityModel.json   (play quality → rating, used by the app)
 *   src/data/botCalibration.json (bot ratings per category, used by the app)
 *   calibration-data/skills.next.json (proposed skills for the next iteration)
 *   CALIBRATION.md               (human-readable report)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ROSTER } from '../../src/bots/roster';
import type { RatedCategory } from '../../src/core/timeControl';
import { gameFeature, qualityRating, type QualityModel } from '../../src/profile/qualityModel';
import { lichessToChesscom } from '../../src/profile/conversion';
import { bootstrapCI, fitElo, type Result } from './bt';
import { DATA, ITER, iterFile, loadSkills, targetLichessBlitz, SF_LEVELS } from './common';
import { fitCategory, loadHumanSides, type FitReport } from './fitHuman';
import { sidesOf } from './compact';

const CATS: RatedCategory[] = ['bullet', 'blitz', 'rapid'];
const r0 = (x: number) => Math.round(x);

function readJsonl<T>(prefix: string): T[] {
  const out: T[] = [];
  for (let k = 0; k < 16; k++) {
    const f = `${DATA}/${prefix}.shard${k}.jsonl`;
    if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) out.push(JSON.parse(l) as T);
  }
  return out;
}

// ---------- 1. Human quality model ----------
const sides = loadHumanSides();
const reports: Record<string, FitReport[]> = { accuracy: [], logLoss: [], contestedAccuracy: [] };
for (const feature of ['accuracy', 'logLoss', 'contestedAccuracy'] as const)
  for (const cat of CATS) {
    const r = fitCategory(sides, cat, feature);
    if (r) reports[feature]!.push(r);
  }
const meanRes = (k: string) => {
  const rs = reports[k]!;
  return rs.length ? rs.reduce((a, r) => a + r.resolution, 0) / rs.length : 0;
};
const feature = (['contestedAccuracy', 'accuracy', 'logLoss'] as const).reduce((best, k) => (meanRes(k) > meanRes(best) ? k : best));
const qm: QualityModel = { feature, generatedAt: new Date().toISOString(), categories: {} };
for (const r of reports[feature]!) qm.categories[r.cat] = r.model;
writeFileSync('src/data/qualityModel.json', JSON.stringify(qm, null, 2) + '\n');

// ---------- 2. Bot-vs-bot spacing (Bradley–Terry) ----------
interface GG {
  id: string;
  white: string;
  black: string;
  result: number;
  reason: string;
}
const gauntlet = readJsonl<GG>(iterFile('gauntlet'));
const botGames = gauntlet.filter((g) => !g.white.startsWith('sf') && !g.black.startsWith('sf'));
const results: Result[] = botGames.map((g) => ({ a: g.white, b: g.black, score: g.result }));
const prior: Record<string, { mean: number; sd: number }> = {};
for (const b of ROSTER) prior[b.id] = { mean: targetLichessBlitz(b.designRating), sd: 400 };
const bt = fitElo(results, { prior });
const btCI = bootstrapCI(results, { prior }, 50);
const gamesPer = new Map<string, number>();
for (const g of gauntlet) for (const p of [g.white, g.black]) gamesPer.set(p, (gamesPer.get(p) ?? 0) + 1);

// SF-anchored view (sanity check only).
const sfResults: Result[] = gauntlet.map((g) => ({ a: g.white, b: g.black, score: g.result }));
const fixed: Record<string, number> = {};
for (const l of SF_LEVELS) fixed[`sf${l}`] = l;
const sfView = fitElo(sfResults, { prior, fixed });
const sfGames = gauntlet.filter((g) => g.white.startsWith('sf') || g.black.startsWith('sf'));

// ---------- 3. Bot quality → rating per category ----------
interface BA {
  id: string;
  white: string;
  black: string;
  plies: Array<[number, number, number]>;
}
const botAnalyses = readJsonl<BA>(iterFile('bot-analysis'));
const botFeatures = new Map<string, number[]>();
for (const g of botAnalyses) {
  const s = sidesOf(g.plies);
  for (const [q, id] of [
    [s.w, g.white],
    [s.b, g.black],
  ] as const) {
    const v = q && q.n >= 10 ? gameFeature(q, feature) : null;
    if (v !== null) (botFeatures.get(id) ?? botFeatures.set(id, []).get(id)!).push(v);
  }
}
const quality: Record<string, Partial<Record<RatedCategory, { rating: number; se: number; games: number }>>> = {};
for (const b of ROSTER) {
  quality[b.id] = {};
  const fs = botFeatures.get(b.id) ?? [];
  for (const cat of CATS) {
    const q = qualityRating(fs, cat, qm);
    if (q) quality[b.id]![cat] = { rating: q.rating, se: q.se, games: q.games };
  }
}

// ---------- 4. Anchor BT spacing to human quality per category ----------
const anchor: Partial<Record<RatedCategory, { a: number; b: number; seA: number; nBots: number }>> = {};
const btMean = ROSTER.reduce((s, b) => s + (bt[b.id] ?? 0), 0) / ROSTER.length;
for (const cat of CATS) {
  const pts = ROSTER.filter((b) => quality[b.id]?.[cat] && bt[b.id] !== undefined).map((b) => ({ x: bt[b.id]! - btMean, y: quality[b.id]![cat]!.rating, w: 1 / quality[b.id]![cat]!.se ** 2 }));
  if (pts.length < 3) continue;
  const W = pts.reduce((s, p) => s + p.w, 0);
  const mx = pts.reduce((s, p) => s + p.w * p.x, 0) / W;
  const my = pts.reduce((s, p) => s + p.w * p.y, 0) / W;
  let slopeB = pts.reduce((s, p) => s + p.w * (p.x - mx) * (p.y - my), 0) / pts.reduce((s, p) => s + p.w * (p.x - mx) ** 2, 0);
  slopeB = Math.max(0.6, Math.min(1.4, slopeB));
  const a = my - slopeB * mx;
  // Uncertainty of the level: residual scatter / sqrt(n), floored by the human model floor.
  const resid = pts.map((p) => p.y - (a + slopeB * p.x));
  const rms = Math.sqrt(resid.reduce((s, r) => s + r * r, 0) / pts.length);
  const seA = Math.max(qm.categories[cat]?.floor ?? 25, rms / Math.sqrt(pts.length));
  anchor[cat] = { a, b: slopeB, seA, nBots: pts.length };
}

// ---------- 5. Final bot ratings ----------
const bots: Record<string, { skill: number; ratings: Record<RatedCategory, number>; ci: number; games: number }> = {};
const skills = loadSkills();
for (const b of ROSTER) {
  if (bt[b.id] === undefined) continue;
  const ratings = {} as Record<RatedCategory, number>;
  for (const cat of CATS) {
    const an = anchor[cat] ?? anchor.blitz;
    ratings[cat] = an ? r0(an.a + an.b * (bt[b.id]! - btMean)) : r0(bt[b.id]!);
  }
  const an = anchor.blitz;
  const ci = an ? r0(Math.sqrt((an.b * (btCI[b.id] ?? 100)) ** 2 + (1.96 * an.seA) ** 2)) : r0(btCI[b.id] ?? 200);
  bots[b.id] = { skill: Math.round(skills[b.id]! * 1000) / 1000, ratings, ci, games: gamesPer.get(b.id) ?? 0 };
}
const haveAnchor = Object.keys(anchor).length > 0;
writeFileSync(
  'src/data/botCalibration.json',
  JSON.stringify({ generatedAt: new Date().toISOString(), scale: 'lichess', anchored: haveAnchor, bots }, null, 2) + '\n',
);

// ---------- 6. Proposed skills for the next iteration ----------
// Monotone map skill → blitz rating from the measured bots, then invert at each target
// keeping each bot's personality residual.
const pts = ROSTER.filter((b) => bots[b.id]).map((b) => ({ id: b.id, s: skills[b.id]!, r: bots[b.id]!.ratings.blitz })).sort((a, b) => a.s - b.s);
const smooth = pts.map((p, i) => {
  const win = pts.slice(Math.max(0, i - 2), i + 3);
  return { s: p.s, r: win.reduce((a, q) => a + q.r, 0) / win.length };
});
for (let i = 1; i < smooth.length; i++) smooth[i]!.r = Math.max(smooth[i]!.r, smooth[i - 1]!.r + 1);
const curve = (s: number) => {
  if (!smooth.length) return 0;
  if (s <= smooth[0]!.s) return smooth[0]!.r + (s - smooth[0]!.s) * 2000;
  for (let i = 1; i < smooth.length; i++) if (s <= smooth[i]!.s) {
    const a = smooth[i - 1]!, c = smooth[i]!;
    return a.r + ((s - a.s) / Math.max(1e-9, c.s - a.s)) * (c.r - a.r);
  }
  const last = smooth[smooth.length - 1]!;
  return last.r + (s - last.s) * 2000;
};
const invCurve = (r: number) => {
  let lo = -0.3, hi = 1.3;
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if (curve(m) < r) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
};
const next: Record<string, number> = {};
for (const p of pts) {
  const b = ROSTER.find((x) => x.id === p.id)!;
  const resid = p.r - curve(p.s);
  next[p.id] = Math.round(Math.max(0, Math.min(1, invCurve(targetLichessBlitz(b.designRating) - resid))) * 1000) / 1000;
}
writeFileSync(`${DATA}/skills.next.json`, JSON.stringify(next, null, 2) + '\n');

// ---------- 7. Report ----------
const lines: string[] = [];
const L = (s = '') => lines.push(s);
L('# Calibration report');
L();
L(`Generated ${new Date().toISOString()} by \`npm run calibrate\` (scripts/cal/fit.ts), calibration iteration ${ITER}. All ratings are on the **Lichess** scale unless marked; Chess.com equivalents use the ChessGoals table (approximate).`);
L();
L('## Method (summary)');
L();
L('1. **Human sample.** Public rated Lichess arena games (bullet 1+0/2+1, blitz 3+0/5+0, rapid 10+0), usernames stripped, stratified to ≤ 25 games per 100-point rating bin. Every game is analysed with the app’s own STANDARD analysis (150k nodes/position, lite NNUE).');
L(`2. **Quality model.** Per category we fit the forward curve E[feature | rating] (linear) and its per-game spread, then *invert* it. The feature with the best resolution (rating separation per unit of per-game noise) is used: **${feature}**. Resolution per 1000 rating points: contested accuracy ${(meanRes('contestedAccuracy') * 1000).toFixed(2)}, all-move accuracy ${(meanRes('accuracy') * 1000).toFixed(2)}, log mean loss ${(meanRes('logLoss') * 1000).toFixed(2)}. "Contested" = moves played while the mover's win% was between 10 and 90; moves in already-decided positions inflate accuracy and blur the signal.`);
L('3. **Bot spacing.** Bots play their neighbours one and two rungs away (colours alternating, untimed, same code as the app). Bradley–Terry maximum likelihood with a weak prior (σ = 400) gives relative Elo; 50-round bootstrap gives the intervals.');
L('4. **Anchoring.** A subset of bot games is analysed exactly like the human games. Each bot’s quality-implied rating per category anchors the BT spacing via a weighted fit `rating = a + b·BT` (b clamped to [0.6, 1.4]).');
L('5. **Sanity anchor.** Bots near Stockfish’s `UCI_Elo` range also play `UCI_LimitStrength` Stockfish (100 ms/move). `UCI_Elo` is a computer-pool (CCRL-style) scale, so this column is reported for comparison only, not used.');
L();
L('## Data');
L();
L(`- Human game-sides analysed: ${sides.length} (${CATS.map((c) => `${c} ${sides.filter((s) => s.cat === c).length}`).join(', ')}).`);
L(`- Bot-vs-bot games: ${botGames.length}; vs Stockfish UCI_Elo: ${sfGames.length}; bot games analysed: ${botAnalyses.length}.`);
L(`- Decisive results: ${botGames.filter((g) => g.result !== 0.5).length}, draws: ${botGames.filter((g) => g.result === 0.5).length}, adjudicated: ${gauntlet.filter((g) => g.reason === 'adjudicated').length}.`);
L();
L('## Human quality model');
L();
for (const r of reports[feature]!) {
  const m = r.model;
  L(`### ${r.cat}`);
  L();
  L(`n = ${m.n} game-sides, ratings ${m.range[0]}–${m.range[1]}. Curve coef = [${m.coef.map((c) => c.toFixed(4)).join(', ')}], σ = [${m.sigma.map((c) => c.toFixed(4)).join(', ')}], model floor ±${r0(m.floor)}.`);
  L();
  L('| Bin centre | Game-sides | Implied rating of bin mean |');
  L('|---|---|---|');
  for (const b of r.bins) L(`| ${b.center} | ${b.n} | ${r0(b.implied)} |`);
  L();
}
L('## Anchoring fit');
L();
L('| Category | a (level) | b (scale) | ±SE(a) | Bots used |');
L('|---|---|---|---|---|');
for (const cat of CATS) {
  const an = anchor[cat];
  L(an ? `| ${cat} | ${r0(an.a)} | ${an.b.toFixed(2)} | ${r0(an.seA)} | ${an.nBots} |` : `| ${cat} | — | — | — | not enough data |`);
}
L();
L('## Bots');
L();
L('| # | Bot | Style | Design (CC-style) | Target (Lichess blitz) | BT (rel.) | ±95% | Quality-implied blitz | **Blitz** | Bullet | Rapid | ≈ Chess.com blitz | SF-anchored | Games |');
L('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
ROSTER.forEach((b, i) => {
  const c = bots[b.id];
  if (!c) return;
  const qb = quality[b.id]?.blitz;
  L(
    `| ${i + 1} | ${b.name}${b.boss ? ' (boss)' : ''} | ${b.personality} | ${b.designRating} | ${r0(targetLichessBlitz(b.designRating))} | ${r0(bt[b.id]! - btMean)} | ±${r0(btCI[b.id] ?? 0)} | ${qb ? `${r0(qb.rating)} ±${r0(qb.se)} (${qb.games}g)` : '—'} | **${c.ratings.blitz}** | ${c.ratings.bullet} | ${c.ratings.rapid} | ${r0(lichessToChesscom(c.ratings.blitz, 'blitz').rating)} | ${r0(sfView[b.id] ?? 0)} | ${c.games} |`,
  );
});
L();
L('## Adjacent-rung separation');
L();
L('Difference in relative Elo between consecutive rungs and whether it exceeds the combined uncertainty (≈ 1.96 σ of the difference, assuming independence).');
L();
L('| Lower → upper | Δ Elo | ±95% | Clearly different? |');
L('|---|---|---|---|');
for (let i = 1; i < ROSTER.length; i++) {
  const a = ROSTER[i - 1]!.id, b = ROSTER[i]!.id;
  if (bt[a] === undefined || bt[b] === undefined) continue;
  const d = bt[b]! - bt[a]!;
  const ci = Math.sqrt((btCI[a] ?? 0) ** 2 + (btCI[b] ?? 0) ** 2);
  L(`| ${ROSTER[i - 1]!.name} → ${ROSTER[i]!.name} | ${r0(d)} | ±${r0(ci)} | ${d > ci ? 'yes' : d > 0 ? 'ordered, not significant' : '**no — inverted**'} |`);
}
L();
L('## Discussion and limitations');
L();
const rs = reports[feature]!.map((r) => `${r.cat} r = ${r.r.toFixed(2)}`).join(', ');
L(`- **Move quality is a weak per-game signal.** The per-game correlation between ${feature} and rating is ${rs}. One game pins a rating only to within roughly ±1,000 points; the estimate becomes useful over dozens of games. The app therefore leans on results (Glicko-2) early and lets quality contribute as games accumulate, with honest ranges.`);
L('- **Bots are not humans.** Bot ratings are their bot-vs-bot strength, anchored so that their *move quality* matches humans of the stated rating. A bot can still be stronger or weaker against *you* than a human of the same rating — e.g. if you are good at exploiting its specific error model. The Glicko-2 part of your estimate uses your actual results against the bots, and the quality part is independent of the bots, so both views are shown.');
L(`- **Adjudication.** ${gauntlet.filter((g) => g.reason === 'adjudicated').length} of ${gauntlet.length} calibration games were adjudicated (a ≥ 7-pawn advantage for 12 plies counts as a win; a dead-level 60-ply stretch after move 60 as a draw). This assumes the leader converts, which slightly flatters stronger bots at the bottom, where real beginners often fail to convert.`);
const minR = Math.min(...sides.map((s) => s.rating));
L(`- **Coverage.** The human sample starts at Lichess ${r0(minR)}. Ratings below that (Chess.com ≈ 300–400) are extrapolated along the fitted line; the bottom rungs' labels are least certain.`);
L('- **Stockfish anchor.** `UCI_Elo` is calibrated against computer opponents at long time controls with the full network; here it runs the lite network at 100 ms/move. Its column is for sanity only.');
L('- **Reproduce:** `npx tsx scripts/fetch-human.ts` (then `--crawl <cat>` to fill thin rating bins), then `npm run calibrate`. Every step is resumable. Raw per-game results are in `calibration-data/*.jsonl`.');
L();
writeFileSync('CALIBRATION.md', lines.join('\n') + '\n');
console.log(`feature=${feature}; human sides=${sides.length}; bot games=${botGames.length}; analysed bot games=${botAnalyses.length}`);
console.log('anchor', JSON.stringify(anchor));
console.log('wrote src/data/qualityModel.json, src/data/botCalibration.json, calibration-data/skills.next.json, CALIBRATION.md');
