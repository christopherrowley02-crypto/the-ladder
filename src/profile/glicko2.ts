/**
 * Glicko-2 (Glickman, "Example of the Glicko-2 system", 2013). Ratings are on the
 * Glicko scale (1500 / 350); internally converted to μ/φ with the 173.7178 factor.
 */
export interface Glicko {
  rating: number;
  rd: number;
  vol: number;
}

export interface GlickoResult {
  rating: number;
  rd: number;
  /** 1, 0.5 or 0 from the player's point of view. */
  score: number;
}

const SCALE = 173.7178;
export const DEFAULT_GLICKO: Glicko = { rating: 1500, rd: 350, vol: 0.06 };
export const TAU = 0.5;

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
const E = (mu: number, muj: number, phij: number) => 1 / (1 + Math.exp(-g(phij) * (mu - muj)));

/** One rating period. With no games, only the RD grows. */
export function glickoUpdate(p: Glicko, games: GlickoResult[], tau = TAU): Glicko {
  const mu = (p.rating - 1500) / SCALE;
  const phi = p.rd / SCALE;
  const sigma = p.vol;
  if (games.length === 0) {
    const phiStar = Math.sqrt(phi * phi + sigma * sigma);
    return { rating: p.rating, rd: Math.min(350, phiStar * SCALE), vol: sigma };
  }
  let vInv = 0;
  let deltaSum = 0;
  for (const o of games) {
    const muj = (o.rating - 1500) / SCALE;
    const phij = o.rd / SCALE;
    const e = E(mu, muj, phij);
    const gj = g(phij);
    vInv += gj * gj * e * (1 - e);
    deltaSum += gj * (o.score - e);
  }
  const v = 1 / vInv;
  const delta = v * deltaSum;

  // Volatility via the Illinois algorithm (step 5 of the paper).
  const a = Math.log(sigma * sigma);
  const f = (x: number) => {
    const ex = Math.exp(x);
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * (phi * phi + v + ex) ** 2) - (x - a) / (tau * tau);
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) B = Math.log(delta * delta - phi * phi - v);
  else {
    let k = 1;
    while (f(a - k * tau) < 0) k++;
    B = a - k * tau;
  }
  let fA = f(A);
  let fB = f(B);
  for (let i = 0; i < 100 && Math.abs(B - A) > 1e-6; i++) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else fA /= 2;
    B = C;
    fB = fC;
  }
  const sigmaNew = Math.exp(A / 2);
  const phiStar = Math.sqrt(phi * phi + sigmaNew * sigmaNew);
  const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muNew = mu + phiNew * phiNew * deltaSum;
  return { rating: muNew * SCALE + 1500, rd: phiNew * SCALE, vol: sigmaNew };
}

/** Expected score vs an opponent (for display). */
export function expectedScore(p: Glicko, opp: { rating: number; rd: number }): number {
  return E((p.rating - 1500) / SCALE, (opp.rating - 1500) / SCALE, Math.sqrt((p.rd / SCALE) ** 2 + (opp.rd / SCALE) ** 2));
}
