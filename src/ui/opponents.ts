import type { Opponent } from '../game/opponent';
import { StockfishOpponent } from '../game/stockfishOpponent';
import { getPlayEngine } from '../engine/browserTransport';

export interface OpponentChoice {
  id: string;
  name: string;
  description: string;
}

/** Opponent registry. Ladder bots are added in milestone 2. */
export function opponentChoices(): OpponentChoice[] {
  return [{ id: 'stockfish', name: 'Stockfish (full strength)', description: 'Lite NNUE, ~1 s per move. For sparring, not for the ladder.' }];
}

export function createOpponent(id: string): Opponent {
  if (id === 'stockfish') return new StockfishOpponent(getPlayEngine());
  throw new Error(`unknown opponent ${id}`);
}
