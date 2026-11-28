import { describe, expect, it } from 'vitest';
import { ccToLichess, lichessToChesscom } from './conversion';

describe('rating conversion', () => {
  it('matches table rows exactly', () => {
    expect(ccToLichess(800, 'blitz').rating).toBe(1290);
    expect(lichessToChesscom(1555, 'blitz').rating).toBe(1200);
    expect(lichessToChesscom(1740, 'rapid').rating).toBe(1420);
    expect(lichessToChesscom(1515, 'bullet').rating).toBe(1100);
  });
  it('is monotonic and round-trips in every category', () => {
    for (const cat of ['bullet', 'blitz', 'rapid'] as const) {
      let prev = -Infinity;
      for (let r = 900; r <= 2700; r += 13) {
        const cc = lichessToChesscom(r, cat).rating;
        expect(cc).toBeGreaterThan(prev);
        prev = cc;
        expect(ccToLichess(cc, cat).rating).toBeCloseTo(r, 6);
      }
    }
  });
  it('flags extrapolation below the table', () => {
    const r = ccToLichess(400, 'blitz');
    expect(r.extrapolated).toBe(true);
    expect(r.rating).toBeGreaterThan(950);
    expect(r.rating).toBeLessThan(1090);
    expect(lichessToChesscom(1300, 'blitz').extrapolated).toBe(false);
  });
  it('Lichess runs higher than Chess.com at low levels', () => {
    expect(lichessToChesscom(1400, 'blitz').rating).toBeLessThan(1000);
  });
});
