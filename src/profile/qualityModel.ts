import type { RatedCategory } from '../core/timeControl';
import model from '../data/qualityModel.json';

/**
 * Play-quality → rating model (spec §4, PLAN R2).
 *
 * Fitted by scripts/cal/fit.ts on real rated Lichess games analysed with the app's
 * own STANDARD analysis. For each time-control category we fit the *forward* curve
 *   E[feature | rating] = c0 + c1·x + c2·x²   (x = (rating − 1500) / 1000)
 * and its per-game spread σ(rating). A player's (or bot's) mean feature over k games is
 * then inverted to a rating. Inverting the forward curve (rather than regressing rating
 * on features) avoids the shrink-toward-the-mean bias of noisy predictors; the standard
 * error is σ / (√k · |slope|), plus a model floor.
 *
 * The feature is a per-game quality score per side (see `gameFeature`).
 */
export interface CategoryModel {
  coef: [number, number, number];
  /** σ(rating) = s0 + s1·x */
  sigma: [number, number];
  /** Rating range covered by the data (inversion is clamped/extrapolated beyond). */
  range: [number, number];
  /** Number of game-sides used for the fit. */
  n: number;
  /** Residual SD of bin means around the curve, in rating points (model floor). */
  floor: number;
}

export type QualityFeature = 'accuracy' | 'logLoss' | 'contestedAccuracy';

export interface QualityModel {
  feature: QualityFeature;
  generatedAt: string | null;
  categories: Partial<Record<RatedCategory, CategoryModel>>;
}

export const QUALITY_MODEL = model as QualityModel;

/** Per-game feature for one side (higher is better); null if the game carries no signal. */
export function gameFeature(q: { accuracy: number; meanLoss: number; contestedAccuracy?: number | null }, kind: QualityFeature): number | null {
  if (kind === 'contestedAccuracy') return q.contestedAccuracy ?? null;
  return kind === 'accuracy' ? q.accuracy : -Math.log(q.meanLoss + 1);
}

const toX = (r: number) => (r - 1500) / 1000;
const fromX = (x: number) => x * 1000 + 1500;

export function forward(m: CategoryModel, rating: number): number {
  const x = toX(rating);
  return m.coef[0] + m.coef[1] * x + m.coef[2] * x * x;
}

export function slope(m: CategoryModel, rating: number): number {
  const x = toX(rating);
  return (m.coef[1] + 2 * m.coef[2] * x) / 1000;
}

export function sigmaAt(m: CategoryModel, rating: number): number {
  return Math.max(1e-6, m.sigma[0] + m.sigma[1] * toX(rating));
}

/** Rating whose expected feature equals `f` (bisection over a generous range). */
export function invert(m: CategoryModel, f: number): number {
  let lo = toX(200);
  let hi = toX(3200);
  const g = (x: number) => m.coef[0] + m.coef[1] * x + m.coef[2] * x * x;
  // Curve is increasing over the fitted range; clamp to the ends outside it.
  if (f <= g(lo)) return fromX(lo);
  if (f >= g(hi)) return fromX(hi);
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (g(mid) < f) lo = mid;
    else hi = mid;
  }
  return fromX((lo + hi) / 2);
}

export interface QualityEstimate {
  rating: number;
  /** Standard error (rating points). */
  se: number;
  games: number;
  meanFeature: number;
}

/** Estimate a rating from per-game quality features for one category. */
export function qualityRating(features: number[], cat: RatedCategory, m: QualityModel = QUALITY_MODEL): QualityEstimate | null {
  const cm = m.categories[cat];
  if (!cm || features.length === 0) return null;
  const mean = features.reduce((a, b) => a + b, 0) / features.length;
  const rating = invert(cm, mean);
  const sl = Math.abs(slope(cm, rating));
  const sampling = sigmaAt(cm, rating) / Math.sqrt(features.length) / Math.max(sl, 1e-9);
  const se = Math.sqrt(sampling ** 2 + cm.floor ** 2);
  return { rating, se: Math.min(se, 800), games: features.length, meanFeature: mean };
}
