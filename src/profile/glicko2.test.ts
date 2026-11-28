import { describe, expect, it } from 'vitest';
import { glickoUpdate, DEFAULT_GLICKO } from './glicko2';

describe('Glicko-2', () => {
  it("reproduces Glickman's worked example", () => {
    const p = glickoUpdate({ rating: 1500, rd: 200, vol: 0.06 }, [
      { rating: 1400, rd: 30, score: 1 },
      { rating: 1550, rd: 100, score: 0 },
      { rating: 1700, rd: 300, score: 0 },
    ]);
    expect(p.rating).toBeCloseTo(1464.06, 1);
    expect(p.rd).toBeCloseTo(151.52, 1);
    expect(p.vol).toBeCloseTo(0.05999, 4);
  });
  it('RD grows without games and is capped at 350', () => {
    const p = glickoUpdate({ rating: 1500, rd: 100, vol: 0.06 }, []);
    expect(p.rd).toBeGreaterThan(100);
    expect(glickoUpdate(DEFAULT_GLICKO, []).rd).toBe(350);
  });
  it('RD shrinks with informative games (evenly matched opponents)', () => {
    let p = DEFAULT_GLICKO;
    for (let i = 0; i < 12; i++) p = glickoUpdate(p, [{ rating: 1500, rd: 50, score: i % 2 }]);
    expect(p.rd).toBeLessThan(130);
    expect(Math.abs(p.rating - 1500)).toBeLessThan(60);
  });
  it('farming a much weaker opponent gains little (PLAN R13)', () => {
    let p = { rating: 1600, rd: 80, vol: 0.06 };
    const start = p.rating;
    for (let i = 0; i < 10; i++) p = glickoUpdate(p, [{ rating: 900, rd: 50, score: 1 }]);
    expect(p.rating - start).toBeLessThan(25);
  });
  it('wins raise and losses lower the rating', () => {
    let p = DEFAULT_GLICKO;
    for (let i = 0; i < 10; i++) p = glickoUpdate(p, [{ rating: 1200, rd: 50, score: 1 }]);
    expect(p.rating).toBeGreaterThan(1500);
    let q = DEFAULT_GLICKO;
    q = glickoUpdate(q, [{ rating: 1500, rd: 50, score: 0 }]);
    expect(q.rating).toBeLessThan(1500);
  });
});
