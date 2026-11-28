import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { buildPgn } from './pgn';
import type { GameRecord, MoveRecord } from './types';
import { detectBoardEnd, hasMatingMaterial, timeoutResult } from './rules';

function playSans(sans: string[], clocks: (number | null)[]): MoveRecord[] {
  const c = new Chess();
  return sans.map((s, i) => {
    const m = c.move(s);
    return { san: m.san, uci: m.lan, color: m.color, fen: c.fen(), timeSpentMs: 1000, clockAfterMs: clocks[i] ?? null };
  });
}

const base: Omit<GameRecord, 'pgn' | 'id' | 'moves'> = {
  uuid: 'x',
  createdAt: Date.UTC(2026, 10, 28, 12),
  endedAt: Date.UTC(2026, 10, 28, 12, 10),
  white: { kind: 'human', name: 'You' },
  black: { kind: 'bot', botId: 'b1', name: 'Pip', rating: 412 },
  userColor: 'w',
  tcId: '3+2',
  category: 'blitz',
  baseSec: 180,
  incSec: 2,
  startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  result: '1-0',
  termination: 'checkmate',
  mode: 'ladder',
  analysisStatus: 'none',
};

describe('buildPgn', () => {
  it('round-trips through chess.js with clock comments', () => {
    const sans = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'];
    const moves = playSans(sans, [180000, 180000, 178500, 179000, 176100, 175000, 174000]);
    const pgn = buildPgn({ ...base, moves });
    expect(pgn).toContain('[TimeControl "180+2"]');
    expect(pgn).toContain('[BlackElo "412"]');
    expect(pgn).toContain('{ [%clk 0:02:58.5] }');
    const c = new Chess();
    c.loadPgn(pgn);
    expect(c.history()).toEqual(sans);
    expect(c.isCheckmate()).toBe(true);
  });

  it('omits clocks for untimed games', () => {
    const moves = playSans(['d4', 'd5'], [null, null]);
    const pgn = buildPgn({ ...base, baseSec: 0, incSec: 0, tcId: 'untimed', category: 'untimed', moves, result: '*', termination: 'abandoned' });
    expect(pgn).not.toContain('%clk');
    expect(pgn).toContain('[TimeControl "-"]');
  });
});

describe('rules', () => {
  it('detects checkmate and stalemate', () => {
    expect(detectBoardEnd(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))).toEqual({ result: '1/2-1/2', termination: 'stalemate' });
    expect(detectBoardEnd(new Chess('R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1'))).toEqual({ result: '1-0', termination: 'checkmate' });
  });
  it('flag vs insufficient material is a draw', () => {
    // White flags, Black only has K+N: draw.
    expect(timeoutResult('8/8/4k3/8/3n4/8/4K2P/8 w - - 0 1', 'w').termination).toBe('timeout-vs-insufficient');
    // White flags, Black has a pawn: Black wins.
    expect(timeoutResult('8/8/4k3/6p1/8/8/4K3/8 w - - 0 1', 'w')).toEqual({ result: '0-1', termination: 'timeout' });
    expect(hasMatingMaterial('8/8/4k3/8/2bn4/8/4K3/8 w - - 0 1', 'b')).toBe(true);
  });
});
