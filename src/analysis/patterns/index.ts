import type { GameRecord } from '../../game/types';
import type { MoveFeatures } from '../../bots/features';
import type { PositionEval } from '../engineEval';
import type { MoveAnalysis } from '../analyzeGame';

export type PatternId =
  | 'hungPiece'
  | 'missedFreeCapture'
  | 'missedMate'
  | 'allowedMate'
  | 'missedFork'
  | 'allowedFork'
  | 'backRank'
  | 'notConverted'
  | 'savedLost';

export interface PatternHit {
  id: PatternId;
  /** Ply of the move the pattern refers to (-1 for whole-game patterns). */
  ply: number;
  /** Colour of the player the pattern is about. */
  color: 'w' | 'b';
  /** Short plain-English description of this instance. */
  detail: string;
}

export interface PatternContext {
  game: GameRecord;
  moves: MoveAnalysis[];
  feats: MoveFeatures[];
  evals: PositionEval[];
  userColor: 'w' | 'b';
}

export type Detector = (ctx: PatternContext) => PatternHit[];

/** Registered detectors (milestone 5). Each must be accurate: wrong tags are worse than none. */
const DETECTORS: Detector[] = [];

export function registerDetector(d: Detector): void {
  DETECTORS.push(d);
}

export function detectPatterns(ctx: PatternContext): PatternHit[] {
  return DETECTORS.flatMap((d) => d(ctx));
}
