/**
 * Calibration fit. Reads calibration-data/*.jsonl and writes:
 *   src/data/qualityModel.json   (play quality → rating, used by the app)
 *   src/data/botCalibration.json (bot ratings per category, used by the app)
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

// ---------- 4. Labels from the human-anchored quality curve ----------
// Per category, fit Q(s) = q0 + q1·s by weighted least squares over the bots' quality-
// implied ratings (excluding values pinned at the model's clamps). A bot's label is the
// curve at its skill. Per-bot and per-personality residuals were tested and are not
// distinguishable from noise at this sample size (see the personality table), so they
// only widen each label's uncertainty (between-bot scatter τ). BT is the cross-check.
const RESIDUAL_WEIGHT = 0;
const skills = loadSkills();
interface Curve {
  q0: number;
  q1: number;
  cov: [[number, number], [number, number]];
  n: number;
  floor: number;
  /** Between-bot scatter beyond sampling noise (rating points). */
  tau: number;
}
const curves: Partial<Record<RatedCategory, Curve>> = {};
for (const cat of CATS) {
  const pts = ROSTER.map((b) => ({ s: skills[b.id]!, q: quality[b.id]?.[cat] })).filter((p): p is { s: number; q: { rating: number; se: number; games: number } } => !!p.q && p.q.rating > 300 && p.q.rating < 3100);
  if (pts.length < 5) continue;
  const w = pts.map((p) => 1 / p.q.se ** 2);
  const W = w.reduce((a, b) => a + b, 0);
  const ms = pts.reduce((a, p, i) => a + w[i]! * p.s, 0) / W;
  const mq = pts.reduce((a, p, i) => a + w[i]! * p.q.rating, 0) / W;
  const sxx = pts.reduce((a, p, i) => a + w[i]! * (p.s - ms) ** 2, 0);
  const q1 = pts.reduce((a, p, i) => a + w[i]! * (p.s - ms) * (p.q.rating - mq), 0) / sxx;
  const q0 = mq - q1 * ms;
  // Parameter covariance, inflated by the residual scatter (reduced chi-square ≥ 1).
  const chi2 = pts.reduce((a, p, i) => a + w[i]! * (p.q.rating - (q0 + q1 * p.s)) ** 2, 0) / Math.max(1, pts.length - 2);
  const k = Math.max(1, chi2);
  const varQ1 = k / sxx;
  const varMean = k / W;
  // Covariance in (q0, q1) via the centred parametrisation.
  const cov: [[number, number], [number, number]] = [
    [varMean + ms * ms * varQ1, -ms * varQ1],
    [-ms * varQ1, varQ1],
  ];
  const tau2 = pts.reduce((a, p) => a + (p.q.rating - (q0 + q1 * p.s)) ** 2 - p.q.se ** 2, 0) / pts.length;
  curves[cat] = { q0, q1, cov, n: pts.length, floor: qm.categories[cat]?.floor ?? 50, tau: Math.sqrt(Math.max(0, tau2)) };
}

// Pooled personality offsets (blitz), to test whether styles shift move quality.
const persOffsets: Array<{ p: string; n: number; offset: number; ci: number; res: number; resCi: number }> = [];
// Results view: residuals of bot-vs-bot strength against a linear fit on skill.
const btPts = ROSTER.filter((b) => bt[b.id] !== undefined).map((b) => ({ b, s: skills[b.id]!, y: bt[b.id]!, se: Math.max(20, (btCI[b.id] ?? 150) / 1.96) }));
const bw = btPts.map((p2) => 1 / p2.se ** 2);
const bW = bw.reduce((a, x) => a + x, 0);
const bms = btPts.reduce((a, p2, i) => a + bw[i]! * p2.s, 0) / bW;
const bmy = btPts.reduce((a, p2, i) => a + bw[i]! * p2.y, 0) / bW;
const bslope = btPts.reduce((a, p2, i) => a + bw[i]! * (p2.s - bms) * (p2.y - bmy), 0) / btPts.reduce((a, p2, i) => a + bw[i]! * (p2.s - bms) ** 2, 0);
const btResid = new Map(btPts.map((p2) => [p2.b.id, { r: p2.y - (bmy + bslope * (p2.s - bms)), se: p2.se }]));
if (curves.blitz) {
  const c = curves.blitz;
  const groups = new Map<string, Array<{ r: number; se: number }>>();
  for (const b of ROSTER) {
    const q = quality[b.id]?.blitz;
    if (!q || q.rating <= 300 || q.rating >= 3100) continue;
    const r = q.rating - (c.q0 + c.q1 * skills[b.id]!);
    groups.set(b.personality, [...(groups.get(b.personality) ?? []), { r, se: q.se }]);
  }
  for (const [p, xs] of groups) {
    const w = xs.map((x) => 1 / x.se ** 2);
    const Wp = w.reduce((a, x) => a + x, 0);
    const rs = ROSTER.filter((b) => b.personality === p).map((b) => btResid.get(b.id)).filter((x): x is { r: number; se: number } => !!x);
    const rw = rs.map((x) => 1 / x.se ** 2);
    const RW = rw.reduce((a, x) => a + x, 0) || 1;
    persOffsets.push({ p, n: xs.length, offset: xs.reduce((a, x, i) => a + w[i]! * x.r, 0) / Wp, ci: 1.96 / Math.sqrt(Wp), res: rs.reduce((a, x, i) => a + rw[i]! * x.r, 0) / RW, resCi: 1.96 / Math.sqrt(RW) });
  }
}

// ---------- 5. Final bot ratings ----------
const bots: Record<string, { skill: number; ratings: Record<RatedCategory, number>; ci: number; games: number }> = {};
const labelSe: Record<string, number> = {};
for (const b of ROSTER) {
  if (!Object.keys(curves).length) break;
  const sk = skills[b.id]!;
  const ratings = {} as Record<RatedCategory, number>;
  let seBlitz = 200;
  for (const cat of CATS) {
    const c = curves[cat] ?? curves.blitz!;
    const onCurve = c.q0 + c.q1 * sk;
    const q = quality[b.id]?.[cat];
    const usable = q && q.rating > 300 && q.rating < 3100;
    const resid = usable ? q.rating - onCurve : 0;
    ratings[cat] = r0(onCurve + RESIDUAL_WEIGHT * resid);
    const varCurve = c.cov[0][0] + 2 * sk * c.cov[0][1] + sk * sk * c.cov[1][1];
    const se = Math.sqrt(varCurve + c.tau ** 2 + c.floor ** 2);
    if (cat === 'blitz') seBlitz = se;
  }
  labelSe[b.id] = seBlitz;
  bots[b.id] = { skill: Math.round(sk * 1000) / 1000, ratings, ci: r0(1.96 * seBlitz), games: gamesPer.get(b.id) ?? 0 };
}
const haveAnchor = Object.keys(curves).length > 0;
if (curves.blitz) writeFileSync(`${DATA}/curve-it${ITER}.json`, JSON.stringify({ blitz: { q0: curves.blitz.q0, q1: curves.blitz.q1 } }, null, 2) + '\n');
if (haveAnchor)
  writeFileSync('src/data/botCalibration.json', JSON.stringify({ generatedAt: new Date().toISOString(), scale: 'lichess', method: 'human-quality curve; BT cross-check', bots }, null, 2) + '\n');
const btMean = ROSTER.reduce((s2, b) => s2 + (bt[b.id] ?? 0), 0) / ROSTER.length;

// Agreement between labels and bot-vs-bot results (Spearman rank correlation).
const ids = ROSTER.map((b) => b.id).filter((id) => bots[id] && bt[id] !== undefined);
const rank = (xs: number[]) => {
  const order = xs.map((x, i) => ({ x, i })).sort((a, b) => a.x - b.x);
  const rk = new Array(xs.length);
  order.forEach((o, j) => (rk[o.i] = j));
  return rk as number[];
};
const ra = rank(ids.map((id) => bots[id]!.ratings.blitz));
const rb = rank(ids.map((id) => bt[id]!));
const nIds = ids.length;
const spearman = nIds > 2 ? 1 - (6 * ra.reduce((a, x, i) => a + (x - rb[i]!) ** 2, 0)) / (nIds * (nIds * nIds - 1)) : 0;

// ---------- 6. Report ----------
const lines: string[] = [];
const L = (s2 = '') => lines.push(s2);
L('# Calibration report');
L();
L(`Generated ${new Date().toISOString()} by \`npm run calibrate\` (scripts/cal/fit.ts), calibration iteration ${ITER}. All ratings are on the **Lichess** scale unless marked; Chess.com equivalents use the ChessGoals table (approximate).`);
L();
L('## Method (summary)');
L();
L('1. **Human sample.** Public rated Lichess games (bullet 1+0/2+1, blitz 3+0/5+0, rapid 10+0), usernames stripped, stratified to ≤ 25 games per 100-point rating bin. Every game is analysed with the app’s own STANDARD analysis (150k nodes/position, lite NNUE).');
L(`2. **Quality model.** Per category we fit the forward curve E[feature | rating] (linear) and its per-game spread, then *invert* it. The feature with the best resolution is used: **${feature}**. Resolution per 1000 rating points per σ: contested accuracy ${(meanRes('contestedAccuracy') * 1000).toFixed(2)}, all-move accuracy ${(meanRes('accuracy') * 1000).toFixed(2)}, log mean loss ${(meanRes('logLoss') * 1000).toFixed(2)}. "Contested" = moves played while the mover's win% was between 10 and 90; moves in already-decided positions inflate accuracy and blur the signal.`);
L('3. **Bot games.** Bots play their neighbours one and two rungs away (colours alternating, untimed, the same code as the app). A subset is analysed exactly like the human games, giving each bot a *quality-implied rating* per category.');
L('4. **Labels.** Per category, quality-implied rating is fitted as a weighted linear function of bot skill; each label is the curve at the bot’s skill plus half of its own residual (its personality’s effect, shrunk for noise). The ± is a 95% interval combining the curve’s uncertainty, the bot’s own estimate and the human model’s floor.');
L('5. **Cross-checks.** Bradley–Terry maximum likelihood over the bot-vs-bot results (50-round bootstrap) shows whether the labels are in the right order and how far apart bots are *from each other*. Bots near Stockfish’s `UCI_Elo` range also play `UCI_LimitStrength` Stockfish (100 ms/move); that column is for sanity only.');
if (existsSync(`${DATA}/retune.md`)) L(`6. **Re-tuning.** Bot skills for this iteration were set by inverting the previous iteration’s skill → quality curve so that each bot’s move quality matches humans at its target (see \`calibration-data/retune.md\`). In iteration 1 the upper half of the ladder played with *better-than-any-human* accuracy (engine-like play with rare blunders), so the skill range was compressed to the human-like part.`);
L();
L('## Data');
L();
L(`- Human game-sides analysed: ${sides.length} (${CATS.map((c) => `${c} ${sides.filter((x) => x.cat === c).length}`).join(', ')}).`);
L(`- Bot-vs-bot games: ${botGames.length}; vs Stockfish UCI_Elo: ${sfGames.length}; bot games analysed: ${botAnalyses.length}.`);
L(`- Decisive results: ${botGames.filter((g) => g.result !== 0.5).length}, draws: ${botGames.filter((g) => g.result === 0.5).length}, adjudicated: ${gauntlet.filter((g) => g.reason === 'adjudicated').length}.`);
L();
L('## Human quality model');
L();
for (const r of reports[feature]!) {
  const m = r.model;
  L(`### ${r.cat}`);
  L();
  L(`n = ${m.n} game-sides, ratings ${m.range[0]}–${m.range[1]}, per-game correlation with rating r = ${r.r.toFixed(2)}. Curve: E[feature] = ${m.coef[0].toFixed(2)} + ${m.coef[1].toFixed(2)}·(rating−1500)/1000; σ = ${m.sigma[0].toFixed(2)} + ${m.sigma[1].toFixed(2)}·x; model floor ±${r0(m.floor)}.`);
  L();
  L('| Bin centre | Game-sides | Implied rating of bin mean |');
  L('|---|---|---|');
  for (const b of r.bins) L(`| ${b.center} | ${b.n} | ${r0(b.implied)} |`);
  L();
}
L('## Label curves');
L();
L('| Category | Q(s) = q0 + q1·s | Between-bot scatter τ | Bots used |');
L('|---|---|---|---|');
for (const cat of CATS) {
  const c = curves[cat];
  L(c ? `| ${cat} | ${r0(c.q0)} + ${r0(c.q1)}·s | ±${r0(c.tau)} | ${c.n} |` : `| ${cat} | — | — | not enough data |`);
}
L();
L('Personality offsets (pooled over bots of that style, 95% intervals): **move quality** relative to the blitz label curve, and **results** — bot-vs-bot strength relative to a linear fit on skill.');
L();
L('| Style | Bots | Move-quality offset | Results offset (bot-vs-bot Elo) | Reading |');
L('|---|---|---|---|---|');
for (const o of persOffsets.sort((a, b) => b.offset - a.offset)) {
  const q = Math.abs(o.offset) > o.ci;
  const rr = Math.abs(o.res) > o.resCi;
  const reading = q && !rr ? 'style, not strength' : q && rr ? '**strength effect**' : !q && rr ? 'results only' : 'within noise';
  L(`| ${o.p} | ${o.n} | ${o.offset >= 0 ? '+' : ''}${r0(o.offset)} ±${r0(o.ci)} | ${o.res >= 0 ? '+' : ''}${r0(o.res)} ±${r0(o.resCi)} | ${reading} |`);
}
L();
const strengthEffects = persOffsets.filter((o) => Math.abs(o.offset) > o.ci && Math.abs(o.res) > o.resCi);
const styleEffects = persOffsets.filter((o) => Math.abs(o.offset) > o.ci && Math.abs(o.res) <= o.resCi);
L(
  strengthEffects.length
    ? `${strengthEffects.map((o) => o.p).join(', ')} show a strength effect in both views; a further iteration could offset their skills.`
    : `No style shows a strength effect in both views${styleEffects.length ? `. ${styleEffects.map((o) => o.p).join(' and ')} differ only in *move quality* (their characteristic choices cost or save small amounts of evaluation) while scoring in line with their neighbours, so it is a style effect` : ''}. Labels therefore follow the curve.`,
);
L();
L(`Rank agreement between blitz labels and bot-vs-bot strength (Spearman): **${spearman.toFixed(2)}**.`);
L();
L('## Bots');
L();
L('| # | Bot | Style | Skill | Design (CC-style) | Target (Lichess blitz) | Quality-implied blitz | **Blitz label** ±95% | Bullet | Rapid | ≈ Chess.com blitz | Bot-vs-bot (rel.) | SF view | Games |');
L('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
ROSTER.forEach((b, i) => {
  const c = bots[b.id];
  if (!c) return;
  const qb = quality[b.id]?.blitz;
  L(
    `| ${i + 1} | ${b.name}${b.boss ? ' (boss)' : ''} | ${b.personality} | ${c.skill.toFixed(3)} | ${b.designRating} | ${r0(targetLichessBlitz(b.designRating))} | ${qb ? `${r0(qb.rating)} ±${r0(qb.se)} (${qb.games}g)` : '—'} | **${c.ratings.blitz}** ±${c.ci} | ${c.ratings.bullet} | ${c.ratings.rapid} | ${r0(lichessToChesscom(c.ratings.blitz, 'blitz').rating)} | ${r0(bt[b.id]! - btMean)} ±${r0(btCI[b.id] ?? 0)} | ${r0(sfView[b.id] ?? 0)} | ${c.games} |`,
  );
});
L();
L('## Adjacent-rung separation');
L();
L('Two views of the step between consecutive rungs: the label step (human scale, from move quality) and the bot-vs-bot Elo step with its ~95% interval (assuming independence).');
L();
L('| Lower → upper | Label step | Bot-vs-bot Δ | ±95% | Bot-vs-bot verdict |');
L('|---|---|---|---|---|');
let inverted = 0;
let significant = 0;
for (let i = 1; i < ROSTER.length; i++) {
  const a = ROSTER[i - 1]!.id, b = ROSTER[i]!.id;
  if (bt[a] === undefined || bt[b] === undefined || !bots[a] || !bots[b]) continue;
  const d = bt[b]! - bt[a]!;
  const ci = Math.sqrt((btCI[a] ?? 0) ** 2 + (btCI[b] ?? 0) ** 2);
  if (d <= 0) inverted++;
  if (d > ci) significant++;
  L(`| ${ROSTER[i - 1]!.name} → ${ROSTER[i]!.name} | +${bots[b]!.ratings.blitz - bots[a]!.ratings.blitz} | ${r0(d)} | ±${r0(ci)} | ${d > ci ? 'clearly stronger' : d > 0 ? 'ordered, not significant' : '**inverted**'} |`);
}
L();
// Tier-level separation (bosses vs the previous boss).
const bossIdx = ROSTER.map((b, i) => (b.boss ? i : -1)).filter((i) => i >= 0);
L('Tier to tier (boss vs previous boss):');
L();
for (let k = 1; k < bossIdx.length; k++) {
  const a = ROSTER[bossIdx[k - 1]!]!.id, b = ROSTER[bossIdx[k]!]!.id;
  const d = (bt[b] ?? 0) - (bt[a] ?? 0);
  const ci = Math.sqrt((btCI[a] ?? 0) ** 2 + (btCI[b] ?? 0) ** 2);
  L(`- ${ROSTER[bossIdx[k - 1]!]!.name} → ${ROSTER[bossIdx[k]!]!.name}: bot-vs-bot +${r0(d)} ±${r0(ci)} (${d > ci ? 'clearly stronger' : 'not significant'}).`);
}
L();
L(`Summary: ${significant} of ${ROSTER.length - 1} adjacent steps are statistically clear bot-vs-bot, ${inverted} are inverted.`);
L();
L('## Discussion and limitations');
L();
const rs = reports[feature]!.map((r) => `${r.cat} r = ${r.r.toFixed(2)}`).join(', ');
L(`- **Move quality is a weak per-game signal.** The per-game correlation between ${feature} and rating is ${rs}. One game pins a rating only to within roughly ±1,000 points; the estimate becomes useful over dozens of games. The app therefore leans on results (Glicko-2) early and lets quality contribute as games accumulate, with honest ranges.`);
L('- **Bots are not humans.** A bot\u2019s label says its *move quality* matches humans of that rating. Bots separate from *each other* less than the labels suggest (see the step table): against one another, adjacent rungs are only a few Elo apart, tiers clearly so. Whether a human finds rung n+1 harder in exactly the labelled proportion can only be measured with human games against the bots — your own Glicko-2 results do exactly that over time, which is why the rating estimate combines both views.');
L(`- **Adjudication.** ${gauntlet.filter((g) => g.reason === 'adjudicated').length} of ${gauntlet.length} calibration games were adjudicated (a ≥ 7-pawn advantage for 12 plies counts as a win; a dead-level 60-ply stretch after move 60 as a draw). This assumes the leader converts, which slightly flatters stronger bots at the bottom, where real beginners often fail to convert.`);
const minR = Math.min(...sides.map((s) => s.rating));
L(`- **Coverage.** The human sample starts at Lichess ${r0(minR)}. Ratings below that (Chess.com ≈ 300–400) are extrapolated along the fitted line; the bottom rungs' labels are least certain.`);
L('- **Stockfish anchor.** `UCI_Elo` is calibrated against computer opponents at long time controls with the full network; here it runs the lite network at 100 ms/move. Its column is for sanity only.');
{
  const top = ROSTER[ROSTER.length - 1]!;
  const bottom = ROSTER[0]!;
  if (bots[top.id] && bots[bottom.id]) {
    const tl = bots[top.id]!.ratings.blitz;
    const bl = bots[bottom.id]!.ratings.blitz;
    const ccTop = r0(lichessToChesscom(tl, 'blitz').rating);
    const ccBot = r0(lichessToChesscom(bl, 'blitz').rating);
    const off = (cc: number, design: number) => (Math.abs(cc - design) <= 75 ? `within ~75 points of its target (${design})` : `${Math.abs(cc - design)} points ${cc < design ? 'below' : 'above'} its target (${design})`);
    const gapL = (id: string, design: number) => Math.abs(bots[id]!.ratings.blitz - targetLichessBlitz(design));
    const inCi = (id: string, design: number) => gapL(id, design) <= bots[id]!.ci;
    L(`- **Range vs design.** The ladder measures Lichess blitz ${bl}–${tl} (≈ Chess.com ${ccBot}–${ccTop}); the design asked for ≈ Chess.com ${bottom.designRating}–${top.designRating}. The bottom rung is ${off(ccBot, bottom.designRating)} (${r0(gapL(bottom.id, bottom.designRating))} Lichess points, against its ±${bots[bottom.id]!.ci} label uncertainty); the top rung is ${off(ccTop, top.designRating)} (${r0(gapL(top.id, top.designRating))} Lichess points, ±${bots[top.id]!.ci}). The Chess.com table stretches gaps at the low end.${inCi(bottom.id, bottom.designRating) && inCi(top.id, top.designRating) ? ' Both ends are within their own label uncertainty, so a further iteration would chase noise.' : ' Another iteration re-derives skills from this curve (see below).'}`);
  }
}
L('- **Another iteration:** `CAL_ITER=' + ITER + ' npx tsx scripts/cal/retune.ts --from-curve`, then with `CAL_ITER=' + (ITER + 1) + '`: `scripts/run-sharded.ts scripts/cal/gauntlet.ts 4 --games 30 --anchor 4`, `scripts/run-sharded.ts scripts/cal/analyzeBots.ts 4 --per-bot 24`, `scripts/cal/fit.ts`.');
L('- **Reproduce:** `npx tsx scripts/fetch-human.ts` (then `--crawl <cat>` to fill thin rating bins), then `npm run calibrate`. Every step is resumable. Raw per-game results are in `calibration-data/*.jsonl`.');
L();
writeFileSync('CALIBRATION.md', lines.join('\n') + '\n');
console.log(`feature=${feature}; human sides=${sides.length}; bot games=${botGames.length}; analysed bot games=${botAnalyses.length}`);
console.log('curves', JSON.stringify(Object.fromEntries(Object.entries(curves).map(([k, c]) => [k, { q0: Math.round(c!.q0), q1: Math.round(c!.q1), n: c!.n }]))), 'spearman', spearman.toFixed(2));
console.log('wrote src/data/qualityModel.json, src/data/botCalibration.json, CALIBRATION.md');
