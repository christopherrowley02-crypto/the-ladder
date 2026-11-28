import type { TimeControl } from '../core/timeControl';
import type { MoveRecord, PlayerInfo } from './types';

export interface OpponentContext {
  startFen: string;
  /** Current position. */
  fen: string;
  history: MoveRecord[];
  /** Opponent's own remaining time (ms), null if untimed. */
  myClockMs: number | null;
  /** Human's remaining time (ms), null if untimed. */
  theirClockMs: number | null;
  incMs: number;
  tc: TimeControl;
  signal: AbortSignal;
}

export interface OpponentMove {
  uci: string;
  /** Diagnostic: why the move was chosen (book, sampled, error type…). */
  reason?: string;
}

/** Anything that can play moves against the user: full Stockfish, a ladder bot… */
export interface Opponent {
  info: PlayerInfo;
  newGame(): Promise<void>;
  /** Resolve with a move. Must honour `signal` (reject or resolve quickly once aborted). */
  pickMove(ctx: OpponentContext): Promise<OpponentMove>;
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('aborted', 'AbortError'));
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, Math.max(0, ms));
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException('aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
