import type { GameRecord } from '../../game/types';
import type { MoveFeatures } from '../../bots/features';
import type { PositionEval } from '../engineEval';
import type { MoveAnalysis } from '../analyzeGame';
import { ALL_DETECTORS } from './detectors';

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

/** Run every detector (see detectors.ts). Each must be accurate: wrong tags are worse than none. */
export function detectPatterns(ctx: PatternContext): PatternHit[] {
  return ALL_DETECTORS.flatMap((d) => d(ctx));
}
