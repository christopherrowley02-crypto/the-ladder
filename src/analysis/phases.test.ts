import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { computePhases } from './phases';

function fensBefore(sans: string[]): string[] {
  const c = new Chess();
  const out: string[] = [];
  for (const s of sans) {
    out.push(c.fen());
    c.move(s);
  }
  return out;
}

describe('computePhases', () => {
  it('first 10 moves are opening in a quiet game', () => {
    const sans = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7 c4 c6 Nc3 Qc7'.split(' ');
    const ph = computePhases(fensBefore(sans));
    expect(ph.slice(0, 20).every((p) => p === 'opening')).toBe(true);
    expect(ph[20]).toBe('middlegame');
  });

  it('extends the opening while still in theory (up to move 15)', () => {
    const sans = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7 c4 c6 Nc3 Qc7'.split(' ');
    const ph = computePhases(fensBefore(sans), 21);
    expect(ph[21]).toBe('opening');
    expect(ph[22]).toBe('opening');
    expect(ph[23]).toBe('middlegame');
  });

  it('enters the endgame when ≤ 6 major/minor pieces remain and never goes back', () => {
    const fens = [
      'r1bqkbnr/pppppppp/2n5/8/8/2N5/PPPPPPPP/R1BQKBNR w KQkq - 2 2',
      '4k3/pp3ppp/8/8/8/8/PP3PPP/R3K2R w - - 0 30', // 2 pieces
      '4k3/pp3ppp/8/8/8/8/PP3PPP/R3K2R b - - 0 30',
    ];
    expect(computePhases(fens)).toEqual(['opening', 'endgame', 'endgame']);
  });

  it('ends the opening early after heavy trades', () => {
    // 10 major/minor pieces left at move 6 (ply 10).
    const fens = ['r2qk2r/ppp2ppp/2n1b3/3p4/3P4/2N1B3/PPP2PPP/R2QK2R w KQkq - 0 6'];
    expect(computePhases(fens, -1, 10)).toEqual(['middlegame']);
  });
});
