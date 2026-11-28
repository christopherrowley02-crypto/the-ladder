import { describe, expect, it } from 'vitest';
import { colorForGame, matchStatus } from './match';

describe('matchStatus (best of 3)', () => {
  it('wins after two wins', () => {
    expect(matchStatus(3, [1, 1]).outcome).toBe('won');
  });
  it('loses after two losses', () => {
    expect(matchStatus(3, [0, 0]).outcome).toBe('lost');
  });
  it('continues at 1–1 and after a draw', () => {
    expect(matchStatus(3, [1, 0]).outcome).toBeNull();
    expect(matchStatus(3, [0.5]).outcome).toBeNull();
  });
  it('1.5–0.5 after two games is not yet decided; 2–1 wins', () => {
    expect(matchStatus(3, [1, 0.5]).outcome).toBeNull();
    expect(matchStatus(3, [1, 0.5, 0.5]).outcome).toBe('won');
  });
  it('stops early when the user can no longer reach a tie', () => {
    // 0, 0.5 → user has 0.5 with one game left: max 1.5 = tie, so not lost yet.
    expect(matchStatus(3, [0, 0.5]).outcome).toBeNull();
    expect(matchStatus(3, [0, 0.5, 0]).outcome).toBe('lost');
  });
  it('goes to sudden death at 1.5–1.5', () => {
    const s = matchStatus(3, [1, 0, 0.5]);
    expect(s.outcome).toBeNull();
    expect(s.tiebreak).toBe(true);
    expect(matchStatus(3, [1, 0, 0.5, 0.5]).tiebreak).toBe(true);
    expect(matchStatus(3, [1, 0, 0.5, 0.5, 1]).outcome).toBe('won');
    expect(matchStatus(3, [1, 0, 0.5, 0]).outcome).toBe('lost');
  });
  it('declares a drawn match after three drawn tiebreaks', () => {
    expect(matchStatus(3, [0.5, 0.5, 0.5, 0.5, 0.5, 0.5]).outcome).toBe('drawn');
  });
});

describe('matchStatus (best of 5, boss)', () => {
  it('needs more than 2.5 points', () => {
    expect(matchStatus(5, [1, 1]).outcome).toBeNull();
    expect(matchStatus(5, [1, 1, 0.5]).outcome).toBeNull();
    expect(matchStatus(5, [1, 1, 1]).outcome).toBe('won');
    expect(matchStatus(5, [1, 1, 0.5, 0.5]).outcome).toBe('won');
  });
  it('a 2.5–2.5 tie after five games goes to sudden death', () => {
    const s = matchStatus(5, [1, 1, 0.5, 0, 0]);
    expect(s.outcome).toBeNull();
    expect(s.tiebreak).toBe(true);
    expect(s.userPoints).toBe(2.5);
  });
});

describe('colorForGame', () => {
  it('alternates', () => {
    expect([0, 1, 2, 3].map((i) => colorForGame('b', i))).toEqual(['b', 'w', 'b', 'w']);
  });
});
