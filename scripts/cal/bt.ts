/**
 * Bradley–Terry / Elo maximum-likelihood ratings from pairwise results (draws = ½),
 * with an optional Gaussian prior per player for stability, and fixed anchors.
 */
export interface Result {
  a: string;
  b: string;
  /** Score of `a` (1, 0.5, 0). */
  score: number;
}

export interface FitOptions {
  prior?: Record<string, { mean: number; sd: number }>;
  fixed?: Record<string, number>;
  iterations?: number;
}

const expected = (ra: number, rb: number) => 1 / (1 + Math.pow(10, (rb - ra) / 400));

export function fitElo(results: Result[], opts: FitOptions = {}): Record<string, number> {
  const players = new Set<string>();
  for (const r of results) {
    players.add(r.a);
    players.add(r.b);
  }
  const R: Record<string, number> = {};
  for (const p of players) R[p] = opts.fixed?.[p] ?? opts.prior?.[p]?.mean ?? 1500;
  const k = Math.log(10) / 400;
  const iters = opts.iterations ?? 400;
  for (let it = 0; it < iters; it++) {
    // Newton step per player (coordinate ascent).
    let maxStep = 0;
    for (const p of players) {
      if (opts.fixed && p in opts.fixed) continue;
      let g = 0;
      let h = 0;
      for (const r of results) {
        if (r.a !== p && r.b !== p) continue;
        const me = r.a === p ? r.a : r.b;
        const op = r.a === p ? r.b : r.a;
        const s = r.a === p ? r.score : 1 - r.score;
        const e = expected(R[me]!, R[op]!);
        g += k * (s - e);
        h += k * k * e * (1 - e);
      }
      const pr = opts.prior?.[p];
      if (pr) {
        g -= (R[p]! - pr.mean) / (pr.sd * pr.sd);
        h += 1 / (pr.sd * pr.sd);
      }
      if (h <= 0) continue;
      const step = Math.max(-200, Math.min(200, g / h));
      R[p]! += step;
      maxStep = Math.max(maxStep, Math.abs(step));
    }
    if (maxStep < 0.01) break;
  }
  return R;
}

/** Bootstrap ~95% half-widths by resampling games. */
export function bootstrapCI(results: Result[], opts: FitOptions, rounds = 60, seed = 1): Record<string, number> {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const samples: Record<string, number[]> = {};
  for (let i = 0; i < rounds; i++) {
    const res = results.map(() => results[Math.floor(rnd() * results.length)]!);
    const fit = fitElo(res, { ...opts, iterations: 150 });
    for (const [p, v] of Object.entries(fit)) (samples[p] ??= []).push(v);
  }
  const out: Record<string, number> = {};
  for (const [p, xs] of Object.entries(samples)) {
    xs.sort((a, b) => a - b);
    out[p] = (xs[Math.floor(xs.length * 0.975) - 1]! - xs[Math.floor(xs.length * 0.025)]!) / 2;
  }
  return out;
}
