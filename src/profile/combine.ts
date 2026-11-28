import type { RatedCategory } from '../core/timeControl';
import { lichessToChesscom } from './conversion';

/**
 * Combining the two estimates (spec §4):
 *   - results-based: Glicko-2 rating r with deviation RD (vs. calibrated bots);
 *   - quality-based: rating q with standard error se (from move quality).
 * They are combined by inverse-variance weighting:
 *     est = (r/RD² + q/se²) / (1/RD² + 1/se²),   SE = 1/√(1/RD² + 1/se²)
 * plus a floor for calibration uncertainty (the bots' anchor), added in quadrature.
 * The range shown is the 80 % interval est ± 1.28·SE, so it narrows as you play.
 */
export const CALIBRATION_FLOOR = 35;
export const Z80 = 1.2816;

export interface RatingEstimate {
  cat: RatedCategory;
  ratedGames: number;
  analysedGames: number;
  glicko: { rating: number; rd: number } | null;
  quality: { rating: number; se: number; games: number } | null;
  /** Lichess scale. */
  mostLikely: number;
  low: number;
  high: number;
  se: number;
  chesscom: { mostLikely: number; low: number; high: number; extrapolated: boolean };
  /** Fewer than 5 rated games: treat as a first impression. */
  provisional: boolean;
}

export function combine(
  cat: RatedCategory,
  glicko: { rating: number; rd: number } | null,
  quality: { rating: number; se: number; games: number } | null,
  ratedGames: number,
  analysedGames: number,
): RatingEstimate | null {
  const parts: Array<{ v: number; se: number }> = [];
  if (glicko && ratedGames > 0) parts.push({ v: glicko.rating, se: glicko.rd });
  if (quality) parts.push({ v: quality.rating, se: quality.se });
  if (!parts.length) return null;
  const w = parts.map((p) => 1 / (p.se * p.se));
  const W = w.reduce((a, b) => a + b, 0);
  const est = parts.reduce((s, p, i) => s + p.v * w[i]!, 0) / W;
  const se = Math.sqrt(1 / W + CALIBRATION_FLOOR ** 2);
  const round10 = (x: number) => Math.round(x / 10) * 10;
  const low = round10(est - Z80 * se);
  const high = round10(est + Z80 * se);
  const cc = (x: number) => lichessToChesscom(x, cat);
  const ccMid = cc(est);
  const ccLow = cc(est - Z80 * se);
  const ccHigh = cc(est + Z80 * se);
  return {
    cat,
    ratedGames,
    analysedGames,
    glicko,
    quality,
    mostLikely: round10(est),
    low,
    high,
    se,
    chesscom: { mostLikely: round10(ccMid.rating), low: round10(ccLow.rating), high: round10(ccHigh.rating), extrapolated: ccMid.extrapolated || ccLow.extrapolated },
    provisional: ratedGames < 5,
  };
}
