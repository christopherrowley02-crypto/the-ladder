import { describe, expect, it } from 'vitest';
import { observe, scoreSkill, scoreFromRating, type SkillGameInput, type SkillNorms, type SkillPly } from './skills';

const ply = (o: Partial<SkillPly>): SkillPly => ({ mine: true, winBefore: 50, loss: 0, secondLoss: 0, isBest: false, shallowAgree: true, phase: 'middlegame', timeMs: 3000, clockBeforeMs: 100_000, ply: 10, ...o });

describe('observe', () => {
  it('collects phase accuracy, calculation and safety observations', () => {
    const g: SkillGameInput = {
      cat: 'blitz',
      baseMs: 180_000,
      score: 1,
      ownBookMoves: 5,
      plies: [
        ply({ phase: 'opening', loss: 0 }),
        ply({ mine: false }),
        ply({ secondLoss: 25, loss: 0, isBest: true, shallowAgree: false, timeMs: 1000 }), // deep only-move found quickly
        ply({ secondLoss: 25, loss: 30, shallowAgree: true, timeMs: 9000 }), // only-move missed, big error
        ply({ phase: 'endgame', winBefore: 99, loss: 0 }), // decided: excluded from accuracy
        ply({ winBefore: 30, loss: 0 }), // worse: a defence observation
        ply({ clockBeforeMs: 5000, loss: 10 }), // time trouble
      ],
    };
    const o = observe(g);
    expect(o.opening).toEqual([100]);
    expect(o.calcAccuracy).toEqual([1, 0]);
    expect(o.calcDepth).toEqual([1]);
    expect(o.calcSpeed).toEqual([100]);
    expect(o.safety).toContain(0);
    expect(o.endgame).toBeUndefined();
    expect(o.clock).toHaveLength(1);
    expect(o.clock![0]).toBeLessThan(70);
    expect(o.defense).toEqual([100]);
    expect(o.openingDepth).toEqual([5]);
  });
  it('records conversion only when a win was reached, defence only when worse', () => {
    const won: SkillGameInput = { cat: 'rapid', baseMs: 600_000, score: 0.5, ownBookMoves: null, plies: [ply({ winBefore: 90 }), ply({ winBefore: 92 }), ply({ winBefore: 50 })] };
    expect(observe(won).conversion).toEqual([0]);
    expect(observe(won).defense).toBeUndefined();
  });
});

const NORMS: SkillNorms = {
  generatedAt: 'test',
  source: 'test',
  norms: { middlegame: { c0: 85, c1: 6, offset: { blitz: 0, bullet: -4, rapid: 2 }, sigma: 12, n: 10000, range: [800, 2600] } },
};

describe('scoreSkill', () => {
  it('inverts the norm curve to a rating and a 1–100 score', () => {
    const obs = new Array(200).fill(0).map(() => ({ v: 91, cat: 'blitz' as const }));
    const s = scoreSkill('middlegame', obs, NORMS);
    expect(s.ratingEq).toBe(2500);
    expect(s.score).toBe(scoreFromRating(2500));
    expect(s.confident).toBe(true);
  });
  it('compares bullet games with bullet players', () => {
    const bullet = scoreSkill('middlegame', new Array(100).fill({ v: 81, cat: 'bullet' }), NORMS);
    const blitz = scoreSkill('middlegame', new Array(100).fill({ v: 85, cat: 'blitz' }), NORMS);
    expect(bullet.ratingEq).toBe(blitz.ratingEq);
  });
  it('is unscored without a norm and unconfident with few observations', () => {
    expect(scoreSkill('endgame', [{ v: 90, cat: 'blitz' }], NORMS).score).toBeNull();
    const few = scoreSkill('middlegame', [{ v: 85, cat: 'blitz' }], NORMS);
    expect(few.confident).toBe(false);
    expect(few.plusMinus!).toBeGreaterThan(20);
  });
  it('maps ratings onto 1–100', () => {
    expect(scoreFromRating(1600)).toBe(50);
    expect(scoreFromRating(100)).toBe(1);
    expect(scoreFromRating(3500)).toBe(100);
  });
});

describe('partial pooling', () => {
  const obs = (v: number, n: number) => Array.from({ length: n }, () => ({ v, cat: 'blitz' as const }));
  it('starts at your overall rating and moves with evidence', () => {
    const prior = { rating: 1500, sd: 250 };
    const none = scoreSkill('middlegame', [], NORMS, prior);
    expect(none.ratingEq).toBe(1500);
    expect(none.weight).toBe(0);
    // 85 + 6·x = 91 → x = 1 → 2500 on its own; few observations barely move it, many move it a lot.
    const few = scoreSkill('middlegame', obs(91, 5), NORMS, prior);
    const many = scoreSkill('middlegame', obs(91, 2000), NORMS, prior);
    expect(few.ratingEq!).toBeGreaterThan(1500);
    expect(few.ratingEq!).toBeLessThan(1800);
    expect(many.ratingEq!).toBeGreaterThan(2200);
    expect(many.weight).toBeGreaterThan(few.weight);
    expect(many.plusMinus!).toBeLessThan(few.plusMinus!);
  });
  it('leaves unscored skills unscored', () => {
    expect(scoreSkill('clock', obs(90, 50), NORMS, { rating: 1500, sd: 250 }).score).toBeNull();
  });
});
