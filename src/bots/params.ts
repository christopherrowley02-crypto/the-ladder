/**
 * Strength curve. Every parameter is a function of a single "skill" s ∈ [0, 1].
 * Calibration (scripts/calibrate.ts) measures the rating each bot actually plays at
 * and adjusts each bot's s, so these curves only need the right *shape*.
 */
export interface StrengthParams {
  /** Engine node budget per move. */
  nodes: number;
  multipv: number;
  /** Sampling temperature in win%-points. */
  temperature: number;
  /** Probability of a human-style error event on a given move. */
  errorRate: number;
  /** Error type mix. */
  errorMix: { blunder: number; missTactic: number; drift: number };
  /** Largest win%-loss an error may cost (low bots hang queens, high bots err subtly). */
  maxErrorLoss: number;
  /** Personality bias only applies to moves losing at most this many win%-points. */
  biasWindow: number;
  /** Probability of seeing: own mate-in-1, opponent's mate-in-1 threat, a free piece. */
  seeMateIn1: number;
  seeMateThreat: number;
  seeFreePiece: number;
  /** Beginner habit: moving the same piece again. */
  habitBias: number;
  /** Max plies the bot follows its opening book. */
  bookPlies: number;
  /** Book exit chance per move after the first two. */
  bookExit: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const geo = (a: number, b: number, t: number) => a * Math.pow(b / a, t);

export function strengthParams(skill: number): StrengthParams {
  const s = clamp01(skill);
  const hard = s >= 0.66; // ~1800+: "obvious" things are always seen
  const blunder = Math.max(0, 0.75 - 1.1 * s);
  const missTactic = 0.2 + 0.35 * Math.min(1, s / 0.6) - 0.25 * Math.max(0, s - 0.6);
  const drift = Math.max(0.05, 1 - blunder - missTactic);
  return {
    nodes: Math.round(geo(2000, 120_000, s)),
    multipv: s < 0.5 ? 8 : 6,
    temperature: geo(9, 0.35, s),
    errorRate: geo(0.24, 0.004, s),
    errorMix: { blunder, missTactic, drift },
    maxErrorLoss: s < 0.3 ? 100 : lerp(60, 8, (s - 0.3) / 0.7),
    biasWindow: lerp(6, 2, s),
    seeMateIn1: hard ? 1 : Math.min(1, 0.55 + 0.75 * s),
    seeMateThreat: hard ? 1 : Math.min(1, 0.45 + 0.9 * s),
    seeFreePiece: hard ? 1 : Math.min(1, 0.6 + 0.7 * s),
    habitBias: 2.5 * (1 - s) ** 2,
    bookPlies: Math.round(lerp(3, 20, s)),
    bookExit: lerp(0.35, 0.04, s),
  };
}

/** Map a design rating (Chess.com-style, 400–2500) to an initial skill guess. */
export function initialSkill(designRating: number): number {
  return clamp01((designRating - 400) / 2100);
}
