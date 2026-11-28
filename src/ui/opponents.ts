import type { Opponent } from '../game/opponent';
import { StockfishOpponent } from '../game/stockfishOpponent';
import { getPlayEngine } from '../engine/browserTransport';
import { BotPlayer } from '../bots/BotPlayer';
import { ROSTER, getBot, botRating } from '../bots/roster';
import { personality } from '../bots/personalities';
import type { TcCategory } from '../core/timeControl';

export interface OpponentChoice {
  id: string;
  name: string;
  description: string;
}

export function opponentChoices(): OpponentChoice[] {
  return [
    ...ROSTER.map((b) => ({
      id: b.id,
      name: `${b.name} (${Math.round(botRating(b).rating)})`,
      description: `${personality(b.personality).name} — ${b.bio}`,
    })),
    { id: 'stockfish', name: 'Stockfish (full strength)', description: 'Lite NNUE, ~1 s per move. For sparring; not part of the ladder.' },
  ];
}

export function createOpponent(id: string, category: TcCategory = 'blitz'): Opponent {
  if (id === 'stockfish') return new StockfishOpponent(getPlayEngine());
  return new BotPlayer(getBot(id), getPlayEngine(), undefined, category);
}
