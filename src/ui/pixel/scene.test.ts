import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { PixelScene, SH, SW, timeOfDay } from './Scene';
import { AVATARS } from './avatars';

describe('pixel scenes', () => {
  it('picks the time of day from the clock', () => {
    expect(timeOfDay(new Date(2026, 0, 1, 6))).toBe('dawn');
    expect(timeOfDay(new Date(2026, 0, 1, 12))).toBe('day');
    expect(timeOfDay(new Date(2026, 0, 1, 18))).toBe('dusk');
    expect(timeOfDay(new Date(2026, 0, 1, 23))).toBe('night');
  });

  it('renders every variant with pixels inside the frame', () => {
    for (const [kind, time] of [['valley', 'dawn'], ['valley', 'day'], ['valley', 'dusk'], ['valley', 'night'], ['city', 'night']] as const) {
      const html = renderToStaticMarkup(createElement(PixelScene, { kind, time, you: AVATARS[0]!.portrait, opponent: AVATARS[1]!.portrait }));
      expect(html).toContain(`viewBox="0 0 ${SW} ${SH}"`);
      const xs = [...html.matchAll(/<rect x="(-?\d+)" y="(-?\d+)" width="(\d+)"/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])] as const);
      expect(xs.length).toBeGreaterThan(200);
      // Static layers stay inside the 160×64 frame (rain and clouds are translated groups).
      const inside = xs.filter(([x, y, w]) => x >= 0 && x + w <= SW && y >= 0 && y < SH);
      expect(inside.length / xs.length).toBeGreaterThan(0.8);
    }
  });
});
