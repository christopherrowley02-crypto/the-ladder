import { describe, expect, it } from 'vitest';
import { buildScene, drawScene, SH, SW, timeOfDay } from './sceneGen';
import { AVATARS } from './avatars';

const VARIANTS = [['valley', 'dawn'], ['valley', 'day'], ['valley', 'dusk'], ['valley', 'night'], ['city', 'night']] as const;
const frame = (kind: 'valley' | 'city', time: 'dawn' | 'day' | 'dusk' | 'night', ms: number, extra: object = {}) => {
  const out = new Uint8ClampedArray(SW * SH * 4);
  drawScene(buildScene({ kind, time, seed: 'x', you: AVATARS[0]!.portrait, opponent: AVATARS[1]!.portrait, ...extra }), ms, out);
  return out;
};
const differing = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.reduce((n, v, i) => n + (v !== b[i] ? 1 : 0), 0);

describe('pixel scenes', () => {
  it('picks the time of day from the clock', () => {
    expect(timeOfDay(new Date(2026, 0, 1, 6))).toBe('dawn');
    expect(timeOfDay(new Date(2026, 0, 1, 12))).toBe('day');
    expect(timeOfDay(new Date(2026, 0, 1, 18))).toBe('dusk');
    expect(timeOfDay(new Date(2026, 0, 1, 23))).toBe('night');
  });

  it('fills the whole frame with opaque pixels in every variant', () => {
    for (const [kind, time] of VARIANTS) {
      const f = frame(kind, time, 1234);
      const colours = new Set<string>();
      for (let i = 0; i < f.length; i += 4) {
        expect(f[i + 3]).toBe(255);
        colours.add(`${f[i]},${f[i + 1]},${f[i + 2]}`);
      }
      expect(colours.size).toBeGreaterThan(20);
    }
  });

  it('moves over time, and the same moment always looks the same', () => {
    for (const [kind, time] of VARIANTS) {
      expect(differing(frame(kind, time, 0), frame(kind, time, 0))).toBe(0);
      expect(differing(frame(kind, time, 0), frame(kind, time, 3000))).toBeGreaterThan(50);
      // Only small parts move: the backdrop itself is static.
      expect(differing(frame(kind, time, 0), frame(kind, time, 3000))).toBeLessThan(SW * SH * 4 * 0.2);
    }
  });

  it('draws you, your opponent and the table where they belong', () => {
    const alone = frame('valley', 'day', 0, { you: undefined, opponent: undefined });
    expect(differing(alone, frame('valley', 'day', 0, { opponent: undefined }))).toBeGreaterThan(200);
    expect(differing(frame('valley', 'day', 0), frame('valley', 'day', 0, { duel: true }))).toBeGreaterThan(200);
  });
});
