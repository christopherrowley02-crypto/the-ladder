import { existsSync, readFileSync } from 'node:fs';
import type { RatedCategory } from '../../src/core/timeControl';
import { gameFeature, invert, slope, sigmaAt, type CategoryModel, type QualityModel } from '../../src/profile/qualityModel';
import { sidesOf } from './compact';
import { DATA } from './common';

export interface HumanSide {
  cat: RatedCategory;
  rating: number;
  accuracy: number;
  meanLoss: number;
  blunderRate: number;
  contestedAccuracy: number | null;
  n: number;
}

export function loadHumanSides(): HumanSide[] {
  const out: HumanSide[] = [];
  for (let k = 0; k < 16; k++) {
    const f = `${DATA}/human-analysis.shard${k}.jsonl`;
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, 'utf8').split('\n').filter(Boolean)) {
      const g = JSON.parse(line) as { cat: RatedCategory; wr: number; br: number; plies: Array<[number, number, number]> };
      const s = sidesOf(g.plies);
      for (const [q, rating] of [
        [s.w, g.wr],
        [s.b, g.br],
      ] as const) {
        // Very short games say little about quality.
        if (q && q.n >= 10) out.push({ cat: g.cat, rating, accuracy: q.accuracy, meanLoss: q.meanLoss, blunderRate: q.blunderRate, contestedAccuracy: q.contestedAccuracy, n: q.n });
      }
    }
  }
  return out;
}

/** Least squares for y ≈ c0 + c1 x + c2 x² (optionally weighted). */
export function quadFit(xs: number[], ys: number[], ws?: number[]): [number, number, number] {
  const S = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const T = [0, 0, 0];
  xs.forEach((x, i) => {
    const w = ws?.[i] ?? 1;
    const v = [1, x, x * x];
    for (let a = 0; a < 3; a++) {
      T[a]! += w * v[a]! * ys[i]!;
      for (let b = 0; b < 3; b++) S[a]![b]! += w * v[a]! * v[b]!;
    }
  });
  // Solve 3x3 by Cramer's rule.
  const det = (m: number[][]) =>
    m[0]![0]! * (m[1]![1]! * m[2]![2]! - m[1]![2]! * m[2]![1]!) - m[0]![1]! * (m[1]![0]! * m[2]![2]! - m[1]![2]! * m[2]![0]!) + m[0]![2]! * (m[1]![0]! * m[2]![1]! - m[1]![1]! * m[2]![0]!);
  const D = det(S);
  const col = (k: number) => S.map((row, i) => row.map((v, j) => (j === k ? T[i]! : v)));
  return [det(col(0)) / D, det(col(1)) / D, det(col(2)) / D];
}

const toX = (r: number) => (r - 1500) / 1000;

export interface FitReport {
  feature: QualityModel['feature'];
  cat: RatedCategory;
  model: CategoryModel;
  resolution: number;
  /** Per-game Pearson correlation between the feature and rating. */
  r: number;
  bins: Array<{ center: number; n: number; mean: number; implied: number }>;
}

export function fitCategory(sides: HumanSide[], cat: RatedCategory, feature: QualityModel['feature']): FitReport | null {
  const data = sides.filter((s) => s.cat === cat && gameFeature(s, feature) !== null);
  if (data.length < 60) return null;
  const xs = data.map((s) => toX(s.rating));
  const ys = data.map((s) => gameFeature(s, feature)!);
  // Linear forward curve: with per-game correlations around 0.3, a quadratic overfits
  // the sparse ends of the rating range.
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const b1 = xs.reduce((s, x, i) => s + (x - mx) * (ys[i]! - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (!(b1 > 0)) return null; // no usable signal
  const coef: [number, number, number] = [my - b1 * mx, b1, 0];
  const lo = Math.min(...data.map((s) => s.rating));
  const hi = Math.max(...data.map((s) => s.rating));
  // Spread: E|resid| · sqrt(pi/2) ≈ σ, linear in x.
  const absRes = data.map((_s, i) => Math.abs(ys[i]! - (coef[0] + coef[1] * xs[i]! + coef[2] * xs[i]! ** 2)) * Math.sqrt(Math.PI / 2));
  const sq = quadFit(xs, absRes);
  const mxs = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sigma: [number, number] = [sq[0] + sq[2] * mxs * mxs, sq[1] + 2 * sq[2] * mxs];
  const model: CategoryModel = { coef, sigma, range: [Math.round(lo), Math.round(hi)], n: data.length, floor: 0 };
  // Bins: implied rating of each bin's mean feature vs its centre -> model floor.
  const bins: FitReport['bins'] = [];
  for (let c = Math.floor(lo / 100) * 100; c <= hi; c += 100) {
    const inBin = data.filter((s) => s.rating >= c && s.rating < c + 100);
    if (inBin.length < 8) continue;
    const mean = inBin.reduce((a, s) => a + gameFeature(s, feature)!, 0) / inBin.length;
    bins.push({ center: c + 50, n: inBin.length, mean, implied: invert(model, mean) });
  }
  // Floor: excess RMS of bin residuals beyond what sampling noise explains.
  let excess = 0;
  let wsum = 0;
  for (const b of bins) {
    const sampling = sigmaAt(model, b.center) / Math.sqrt(b.n) / Math.max(1e-9, Math.abs(slope(model, b.center)));
    excess += b.n * Math.max(0, (b.implied - b.center) ** 2 - sampling ** 2);
    wsum += b.n;
  }
  model.floor = Math.max(25, Math.sqrt(excess / Math.max(1, wsum)));
  // Resolution: rating separation per unit noise, averaged over the data range.
  let res = 0;
  let k = 0;
  for (let r = Math.max(900, lo); r <= Math.min(2400, hi); r += 50) {
    res += Math.abs(slope(model, r)) / sigmaAt(model, r);
    k++;
  }
  const sx = Math.sqrt(xs.reduce((a, x) => a + (x - mx) ** 2, 0) / xs.length);
  const sy = Math.sqrt(ys.reduce((a, y) => a + (y - my) ** 2, 0) / ys.length);
  return { feature, cat, model, resolution: k ? res / k : 0, r: (b1 * sx) / sy, bins };
}
