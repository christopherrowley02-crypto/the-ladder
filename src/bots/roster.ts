import type { PersonalityId } from './personalities';
import { initialSkill } from './params';
import calibration from '../data/botCalibration.json';
import type { RatedCategory } from '../core/timeControl';

export type TierId = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';

export interface Tier {
  id: TierId;
  name: string;
  blurb: string;
}

export const TIERS: Tier[] = [
  { id: 'pawn', name: 'Pawn', blurb: 'First steps: stop hanging pieces, start punishing them.' },
  { id: 'knight', name: 'Knight', blurb: 'Simple tactics and safe development.' },
  { id: 'bishop', name: 'Bishop', blurb: 'Plans, pawn structures and two-move combinations.' },
  { id: 'rook', name: 'Rook', blurb: 'Solid club players with real styles.' },
  { id: 'queen', name: 'Queen', blurb: 'Strong players who punish inaccuracies.' },
  { id: 'king', name: 'King', blurb: 'Master-level opposition.' },
];

export interface BotDef {
  id: string;
  name: string;
  tier: TierId;
  boss: boolean;
  personality: PersonalityId;
  /** Design target on a Chess.com-style scale (400 = beginner). Not a measurement. */
  designRating: number;
  bio: string;
}

const B = (id: string, name: string, tier: TierId, designRating: number, personality: PersonalityId, bio: string, boss = false): BotDef => ({
  id,
  name,
  tier,
  boss,
  personality,
  designRating,
  bio,
});

/** The ladder, bottom to top. Spacing is tighter at the bottom (spec §1). */
export const ROSTER: BotDef[] = [
  B('pip', 'Pip', 'pawn', 400, 'greedy', 'Just learned how the pieces move. Grabs anything shiny.'),
  B('bumble', 'Bumble', 'pawn', 470, 'attacker', 'Brings the queen out on move two and hopes for the best.'),
  B('dot', 'Dot', 'pawn', 540, 'turtle', 'Hides behind a wall of pawns and waits for you to slip.'),
  B('scamp', 'Scamp', 'pawn', 610, 'trapper', 'Knows a couple of cheap tricks and loves springing them.'),
  B('clatter', 'Captain Clatter', 'pawn', 680, 'attacker', 'Charges at your king with everything. Pawn-tier boss.', true),

  B('mira', 'Mira', 'knight', 750, 'greedy', 'Counts material carefully, sometimes too carefully.'),
  B('hobb', 'Hobb', 'knight', 820, 'grinder', 'Develops everything properly and dislikes adventures.'),
  B('juno', 'Juno', 'knight', 890, 'wildcard', 'Opens with whatever feels fun today.'),
  B('tock', 'Tock', 'knight', 960, 'endgame', 'Wants the queens off and a long endgame.'),
  B('galloway', 'Sir Galloway', 'knight', 1030, 'trapper', 'A gentleman with poisoned pawns. Knight-tier boss.', true),

  B('wren', 'Wren', 'bishop', 1100, 'attacker', 'Quick hands and a taste for sacrifices.'),
  B('pell', 'Pell', 'bishop', 1170, 'turtle', 'Never leaves anything undefended, never in a hurry.'),
  B('quill', 'Quill', 'bishop', 1255, 'trapper', 'Every quiet move hides a little point.'),
  B('marlo', 'Marlo', 'bishop', 1340, 'greedy', 'Takes the pawn first and asks questions later.'),
  B('abbess', 'The Abbess', 'bishop', 1425, 'grinder', 'Patient, solid, merciless with small edges. Bishop-tier boss.', true),

  B('fenn', 'Fenn', 'rook', 1510, 'wildcard', 'Offbeat openings that lead somewhere strange.'),
  B('ozzie', 'Ozzie', 'rook', 1595, 'endgame', 'Calm in the middlegame, deadly once the queens go.'),
  B('riva', 'Riva', 'rook', 1680, 'attacker', 'Opposite-side castling and pawn storms.'),
  B('bram', 'Bram', 'rook', 1765, 'turtle', 'A fortress builder. You will have to break in.'),
  B('castellan', 'The Castellan', 'rook', 1850, 'grinder', 'Squeezes every position dry. Rook-tier boss.', true),

  B('selene', 'Selene', 'queen', 1935, 'trapper', 'Sets problems you only notice one move too late.'),
  B('kestrel', 'Kestrel', 'queen', 2045, 'attacker', 'Sharp, fast and fearless.'),
  B('dowager', 'The Dowager', 'queen', 2155, 'endgame', 'Converts the tiniest advantage. Queen-tier boss.', true),

  B('vex', 'Vex', 'king', 2265, 'wildcard', 'Unpredictable and annoyingly sound.'),
  B('halden', 'Halden', 'king', 2375, 'grinder', 'Textbook technique, no visible weaknesses.'),
  B('monarch', 'The Monarch', 'king', 2485, 'balanced', 'The top of the ladder. Plays every phase well.', true),
];

export interface BotCalibration {
  skill: number;
  ratings: Record<RatedCategory, number>;
  /** ± half-width of the ~95% interval for the blitz rating. */
  ci: number;
  games: number;
}

const cal = calibration as { generatedAt: string | null; bots: Record<string, BotCalibration> };

export function botCalibration(id: string): BotCalibration | null {
  return cal.bots[id] ?? null;
}

export function botSkill(b: BotDef): number {
  return botCalibration(b.id)?.skill ?? initialSkill(b.designRating);
}

/**
 * Rating used for display and for the user's Glicko updates, on the Lichess scale for
 * the given category. Falls back to the design target (flagged unmeasured) before calibration.
 */
export function botRating(b: BotDef, cat: RatedCategory = 'blitz'): { rating: number; measured: boolean } {
  const c = botCalibration(b.id);
  if (c) return { rating: c.ratings[cat], measured: true };
  return { rating: b.designRating, measured: false };
}

export function getBot(id: string): BotDef {
  const b = ROSTER.find((x) => x.id === id);
  if (!b) throw new Error(`unknown bot ${id}`);
  return b;
}

export const isCalibrated = () => cal.generatedAt !== null;
