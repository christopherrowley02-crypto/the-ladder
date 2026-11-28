import { beforeAll, describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { identifyOpening, loadOpenings } from './openings';

const ucis = (sans: string) => {
  const c = new Chess();
  return sans.split(' ').map((s) => c.move(s).lan);
};

describe('identifyOpening', () => {
  beforeAll(async () => {
    await loadOpenings();
  });

  it('names the Ruy Lopez Morphy Defense', () => {
    const o = identifyOpening(ucis('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6'))!;
    expect(o.family).toBe('Ruy Lopez');
    expect(o.eco).toMatch(/^C7/);
    expect(o.leftTheoryPly).toBeNull();
  });

  it('names the Sicilian Najdorf and detects leaving theory', () => {
    // 6.Rb1 is not a theory move in the Najdorf.
    const o = identifyOpening(ucis('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Rb1'))!;
    expect(o.name).toContain('Najdorf');
    expect(o.leftTheoryPly).toBe(10);
    expect(o.leftBy).toBe('w');
    expect(o.lastBookPly).toBe(9);
  });

  it('handles transpositions (Queen\'s Gambit Declined via 1.Nf3)', () => {
    const o = identifyOpening(ucis('Nf3 d5 d4 Nf6 c4 e6 Nc3 Be7'))!;
    expect(o.family).toMatch(/Queen's Gambit Declined/);
  });

  it('labels a very offbeat first move', () => {
    const o = identifyOpening(ucis('h4 e5 Rh3'));
    expect(o).not.toBeNull();
    expect(o!.eco).toMatch(/^A00/);
  });

  it('who left theory: Black deviating', () => {
    const o = identifyOpening(ucis('e4 e5 Nf3 Ke7'))!;
    expect(o.leftBy).toBe('b');
    expect(o.leftTheoryPly).toBe(3);
  });
});
