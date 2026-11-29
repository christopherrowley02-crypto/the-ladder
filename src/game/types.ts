import type { Color } from './clock';
import type { TcCategory } from '../core/timeControl';

export type { Color };

export interface MoveRecord {
  san: string;
  uci: string;
  color: Color;
  /** FEN after the move. */
  fen: string;
  /** Wall-clock time spent on this move. */
  timeSpentMs: number;
  /** Remaining clock after the move (incl. increment); null for untimed games. */
  clockAfterMs: number | null;
}

export type GameResult = '1-0' | '0-1' | '1/2-1/2' | '*';

export type Termination =
  | 'checkmate'
  | 'resignation'
  | 'timeout'
  | 'timeout-vs-insufficient'
  | 'stalemate'
  | 'repetition'
  | 'fifty-move'
  | 'insufficient'
  | 'agreement'
  | 'abandoned';

export type PlayerInfo = { kind: 'human'; name: string } | { kind: 'bot'; botId: string; name: string; rating: number };

export type GameMode = 'ladder' | 'free' | 'engine' | 'mirror' | 'placement';

export type AnalysisStatus = 'none' | 'queued' | 'running' | 'done' | 'error';

export interface GameRecord {
  id?: number;
  uuid: string;
  createdAt: number;
  endedAt: number;
  white: PlayerInfo;
  black: PlayerInfo;
  userColor: Color;
  tcId: string;
  category: TcCategory;
  baseSec: number;
  incSec: number;
  startFen: string;
  moves: MoveRecord[];
  result: GameResult;
  termination: Termination;
  mode: GameMode;
  botId?: string;
  matchId?: string;
  rungIndex?: number;
  pgn: string;
  analysisStatus: AnalysisStatus;
}

/** Score of the game from the user's point of view: 1, 0.5 or 0. */
export function userScore(g: Pick<GameRecord, 'result' | 'userColor'>): number {
  if (g.result === '1/2-1/2') return 0.5;
  if (g.result === '*') return 0.5;
  const whiteWon = g.result === '1-0';
  return (whiteWon && g.userColor === 'w') || (!whiteWon && g.userColor === 'b') ? 1 : 0;
}
