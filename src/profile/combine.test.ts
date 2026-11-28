import { describe, expect, it } from 'vitest';
import { combine, CALIBRATION_FLOOR } from './combine';

describe('combine', () => {
  it('returns null with no information', () => {
    expect(combine('blitz', null, null, 0, 0)).toBeNull();
  });
  it('uses a single source as-is, with the calibration floor', () => {
    const e = combine('blitz', { rating: 1400, rd: 100 }, null, 10, 0)!;
    expect(e.mostLikely).toBe(1400);
    expect(e.se).toBeCloseTo(Math.sqrt(100 ** 2 + CALIBRATION_FLOOR ** 2), 6);
    expect(e.low).toBeLessThan(1400);
    expect(e.high).toBeGreaterThan(1400);
  });
  it('weights the more certain estimate more and narrows the range', () => {
    const a = combine('blitz', { rating: 1400, rd: 60 }, { rating: 1600, se: 240, games: 5 }, 20, 5)!;
    expect(a.mostLikely).toBeGreaterThan(1400);
    expect(a.mostLikely).toBeLessThan(1450);
    const only = combine('blitz', { rating: 1400, rd: 60 }, null, 20, 0)!;
    expect(a.high - a.low).toBeLessThanOrEqual(only.high - only.low);
  });
  it('more games → narrower range', () => {
    const early = combine('rapid', { rating: 1300, rd: 250 }, { rating: 1350, se: 400, games: 2 }, 2, 2)!;
    const later = combine('rapid', { rating: 1300, rd: 70 }, { rating: 1350, se: 150, games: 30 }, 30, 30)!;
    expect(later.high - later.low).toBeLessThan(early.high - early.low);
    expect(early.provisional).toBe(true);
    expect(later.provisional).toBe(false);
  });
  it('gives a Chess.com equivalent lower than Lichess at club level', () => {
    const e = combine('blitz', { rating: 1500, rd: 80 }, null, 10, 0)!;
    expect(e.chesscom.mostLikely).toBeLessThan(e.mostLikely);
  });
});
