/**
 * Match rules (PLAN R9): a match is N games (best of N). You advance with more than
 * N/2 points (draws = ½). The match stops as soon as the outcome is decided. If it is
 * level after N games, sudden-death games are played until one is decisive, up to
 * MAX_TIEBREAKS; if still level, the match is drawn and you can try again.
 */
export const MAX_TIEBREAKS = 3;

export type MatchOutcome = 'won' | 'lost' | 'drawn';

export interface MatchStatus {
  userPoints: number;
  botPoints: number;
  played: number;
  /** Null while the match is still running. */
  outcome: MatchOutcome | null;
  /** The next game (if any) is a sudden-death tiebreak. */
  tiebreak: boolean;
  /** Points the user still needs to win the match outright (regular games). */
  toWin: number;
}

/** @param scores user score per game (1, 0.5, 0), in order. */
export function matchStatus(bestOf: number, scores: number[]): MatchStatus {
  const half = bestOf / 2;
  const regular = scores.slice(0, bestOf);
  const extra = scores.slice(bestOf);
  const u = regular.reduce((a, b) => a + b, 0);
  const b = regular.length - u;
  const remaining = bestOf - regular.length;
  const base = { userPoints: u + extra.reduce((a, x) => a + x, 0), botPoints: b + extra.reduce((a, x) => a + (1 - x), 0), played: scores.length };
  if (u > half) return { ...base, outcome: 'won', tiebreak: false, toWin: 0 };
  if (b > half) return { ...base, outcome: 'lost', tiebreak: false, toWin: 0 };
  if (u + remaining < half) return { ...base, outcome: 'lost', tiebreak: false, toWin: 0 };
  if (remaining > 0) return { ...base, outcome: null, tiebreak: false, toWin: Math.max(0, Math.floor(half) + 0.5 - u) };
  // Level after the regular games: sudden death.
  const decisive = extra.find((x) => x !== 0.5);
  if (decisive !== undefined) return { ...base, outcome: decisive === 1 ? 'won' : 'lost', tiebreak: false, toWin: 0 };
  if (extra.length >= MAX_TIEBREAKS) return { ...base, outcome: 'drawn', tiebreak: false, toWin: 0 };
  return { ...base, outcome: null, tiebreak: true, toWin: 1 };
}

/** Colour for game index `i` given the first game's colour: colours alternate. */
export function colorForGame(first: 'w' | 'b', i: number): 'w' | 'b' {
  return i % 2 === 0 ? first : first === 'w' ? 'b' : 'w';
}
