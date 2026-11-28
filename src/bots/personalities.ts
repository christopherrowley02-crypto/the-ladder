import type { MoveFeatures } from './features';
import type { Phase } from '../analysis/phases';

export type PersonalityId = 'attacker' | 'grinder' | 'trapper' | 'turtle' | 'endgame' | 'greedy' | 'wildcard' | 'balanced';

export interface Personality {
  id: PersonalityId;
  name: string;
  blurb: string;
  /** Bias in win%-points for a move, given its features and context. */
  bias: (f: MoveFeatures, ctx: { evalCp: number; phase: Phase }) => number;
  /** Multipliers by phase: temperature (lower = more precise) and node budget. */
  phaseTemp: Partial<Record<Phase, number>>;
  phaseNodes: Partial<Record<Phase, number>>;
  /** Multiplier on the error rate by phase (weak spots). */
  phaseErr: Partial<Record<Phase, number>>;
  /** Relative appeal of move types when this bot makes a "natural-looking" error. */
  appeal: Partial<Record<'capture' | 'check' | 'threat' | 'development' | 'pawn' | 'queen' | 'retreat' | 'same', number>>;
}

const P: Record<PersonalityId, Personality> = {
  attacker: {
    id: 'attacker',
    name: 'Attacker',
    blurb: 'Loves checks, sacrifices and pawn storms; avoids queen trades.',
    bias: (f) =>
      (f.check ? 2.2 : 0) + (f.capture ? 0.6 : 0) + (f.sacrifice ? 2.5 : 0) + (f.towardKing ? 1.2 : 0) + (f.pawnStorm ? 1.5 : 0) + (f.queenTrade ? -3.5 : 0) + (f.retreat ? -1.2 : 0) + f.threats * 0.6,
    phaseTemp: {},
    phaseNodes: {},
    phaseErr: { endgame: 1.3 },
    appeal: { check: 3, capture: 2, threat: 2, queen: 1.5 },
  },
  grinder: {
    id: 'grinder',
    name: 'Positional grinder',
    blurb: 'Quiet improving moves, trades when ahead, squeezes slowly.',
    bias: (f, { evalCp }) =>
      (f.quiet ? 0.8 : 0) + (f.trade && evalCp > 80 ? 1.8 : 0) + (f.queenTrade && evalCp > 80 ? 2 : 0) + (f.sacrifice ? -2.5 : 0) + (f.pawnStorm ? -0.8 : 0) + (f.check ? -0.3 : 0) + (f.weakensOwnKing ? -1.2 : 0),
    phaseTemp: { middlegame: 0.85 },
    phaseNodes: {},
    phaseErr: {},
    appeal: { development: 2, pawn: 2, retreat: 1.5 },
  },
  trapper: {
    id: 'trapper',
    name: 'Trickster',
    blurb: 'Sets traps: offers bait that looks free but isn’t.',
    // The "trap" bonus itself is computed by decide.ts (needs an engine probe); here: mild flavour.
    bias: (f) => (f.threats * 0.8) + (f.check ? 0.6 : 0) + (f.sacrifice ? 0.8 : 0),
    phaseTemp: {},
    phaseNodes: {},
    phaseErr: { endgame: 1.2 },
    appeal: { threat: 3, check: 2, capture: 1.5 },
  },
  turtle: {
    id: 'turtle',
    name: 'Defensive turtle',
    blurb: 'Keeps everything protected, castles early, rarely takes risks.',
    bias: (f) =>
      (f.castle ? 2.5 : 0) + (f.retreat ? 1.2 : 0) + (f.rescues ? 1.5 : 0) + (f.trade ? 0.8 : 0) + (f.sacrifice ? -4 : 0) + (f.weakensOwnKing ? -2 : 0) + (f.pawnStorm ? -1 : 0) + (f.kingWalk ? -1 : 0),
    phaseTemp: {},
    phaseNodes: {},
    phaseErr: { middlegame: 0.9 },
    appeal: { retreat: 3, pawn: 1.5, development: 1.5 },
  },
  endgame: {
    id: 'endgame',
    name: 'Endgame specialist',
    blurb: 'Trades down happily and plays endgames with precision.',
    bias: (f, { evalCp }) => (f.trade ? 1.8 : 0) + (f.queenTrade ? (evalCp > -60 ? 3 : 1) : 0) + (f.sacrifice ? -2 : 0) + (f.kingWalk ? 0.5 : 0),
    phaseTemp: { endgame: 0.5, middlegame: 1.25 },
    phaseNodes: { endgame: 2 },
    phaseErr: { endgame: 0.5, middlegame: 1.25 },
    appeal: { capture: 2, pawn: 1.5 },
  },
  greedy: {
    id: 'greedy',
    name: 'Material grabber',
    blurb: 'Takes anything that isn’t nailed down.',
    bias: (f) => f.capture * 0.9 + (f.exchange > 0 ? 1.5 : 0) + (f.sacrifice ? -2.5 : 0),
    phaseTemp: {},
    phaseNodes: {},
    phaseErr: {},
    appeal: { capture: 4, threat: 1.5, queen: 1.2 },
  },
  wildcard: {
    id: 'wildcard',
    name: 'Wildcard',
    blurb: 'Offbeat openings and unbalancing moves; never boring.',
    bias: (f) => (f.flankPawn ? 1.5 : 0) + (f.rim ? 0.8 : 0) + (f.sacrifice ? 1.2 : 0) + (f.kingWalk ? 0.6 : 0) + (f.trade ? -0.8 : 0) + (f.queenTrade ? -1.5 : 0),
    phaseTemp: { opening: 1.3 },
    phaseNodes: {},
    phaseErr: {},
    appeal: { pawn: 2.5, check: 1.5, same: 1.5 },
  },
  balanced: {
    id: 'balanced',
    name: 'All-rounder',
    blurb: 'No obvious weakness — the complete player.',
    bias: () => 0,
    phaseTemp: {},
    phaseNodes: {},
    phaseErr: {},
    appeal: { capture: 1.5, development: 1.5, check: 1 },
  },
};

export function personality(id: PersonalityId): Personality {
  return P[id];
}

export const PERSONALITIES = Object.values(P);
