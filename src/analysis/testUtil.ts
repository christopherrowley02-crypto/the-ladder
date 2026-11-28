import { Chess } from 'chess.js';
import type { GameRecord, MoveRecord } from '../game/types';

/** Build a GameRecord from SAN moves (tests and dev scripts). */
export function makeGame(sans: string, userColor: 'w' | 'b' = 'w', result: GameRecord['result'] = '*', startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'): GameRecord {
  const c = new Chess(startFen);
  const moves: MoveRecord[] = sans.split(' ').map((s) => {
    const m = c.move(s);
    return { san: m.san, uci: m.lan, color: m.color, fen: c.fen(), timeSpentMs: 2000, clockAfterMs: null };
  });
  return {
    id: 1,
    uuid: 't',
    createdAt: 0,
    endedAt: 0,
    white: userColor === 'w' ? { kind: 'human', name: 'You' } : { kind: 'bot', botId: 'scamp', name: 'Scamp', rating: 610 },
    black: userColor === 'b' ? { kind: 'human', name: 'You' } : { kind: 'bot', botId: 'scamp', name: 'Scamp', rating: 610 },
    userColor,
    tcId: 'untimed',
    category: 'untimed',
    baseSec: 0,
    incSec: 0,
    startFen,
    moves,
    result,
    termination: c.isCheckmate() ? 'checkmate' : 'resignation',
    mode: 'free',
    pgn: '',
    analysisStatus: 'none',
  };
}

