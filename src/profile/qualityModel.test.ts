import { describe, expect, it } from 'vitest';
import { forward, invert, qualityRating, type QualityModel } from './qualityModel';

const m: QualityModel = {
  feature: 'logLoss',
  generatedAt: 'test',
  categories: { blitz: { coef: [-1.5, 0.6, -0.05], sigma: [0.35, -0.05], range: [900, 2500], n: 1000, floor: 40 } },
};

describe('quality model', () => {
  it('inverts the forward curve', () => {
    const cm = m.categories.blitz!;
    for (const r of [900, 1300, 1800, 2400]) expect(invert(cm, forward(cm, r))).toBeCloseTo(r, 3);
  });
  it('standard error shrinks with more games and never below the floor', () => {
    const cm = m.categories.blitz!;
    const f = forward(cm, 1600);
    const one = qualityRating([f], 'blitz', m)!;
    const many = qualityRating(new Array(50).fill(f), 'blitz', m)!;
    expect(one.rating).toBeCloseTo(1600, 3);
    expect(many.se).toBeLessThan(one.se);
    expect(many.se).toBeGreaterThanOrEqual(40);
  });
  it('returns null without a model for the category', () => {
    expect(qualityRating([1], 'rapid', m)).toBeNull();
  });
});
