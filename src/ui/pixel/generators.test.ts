import { describe, expect, it } from 'vitest';
import { generatePalette, generatePortrait, type PortraitSpec } from './portraitGen';
import { walkerPalette, walkerSprite } from './walker';
import { AVATARS, botPortrait } from './avatars';
import { ROSTER } from '../../bots/roster';
import { ICONS } from './icons';

const specs: PortraitSpec[] = [...AVATARS.map((a) => a.portrait), ...ROSTER.map((b) => botPortrait(b))];
const hairs = ['none', 'short', 'long', 'spiky', 'bun', 'fringe', 'curly'] as const;
const accs = ['none', 'glasses', 'crown', 'horns', 'helmet', 'hood', 'tophat', 'headband', 'bow', 'jester'] as const;
for (const h of hairs) for (const a of accs) for (const f of ['none', 'beard', 'moustache'] as const) specs.push({ ...specs[0]!, hair: h, accessory: a, facial: f });

describe('portrait generator', () => {
  it('makes 24×24 sprites whose every pixel has a colour', () => {
    for (const s of specs) {
      const sp = generatePortrait(s);
      const pal = generatePalette(s);
      expect(sp).toHaveLength(24);
      for (const row of sp) {
        expect(row).toHaveLength(24);
        for (const ch of row) if (ch !== '.') expect(pal[ch], `${s.hair}/${s.accessory} slot ${ch}`).toBeDefined();
      }
    }
  });

  it('blinks only around the eyes', () => {
    for (const s of specs.slice(0, 20)) {
      const open = generatePortrait(s);
      const shut = generatePortrait(s, true);
      open.forEach((row, y) => {
        if (y !== 11 && y !== 12) expect(shut[y]).toBe(row);
      });
      expect(shut.join('')).not.toBe(open.join(''));
    }
  });

  it('gives the ladder bots varied looks', () => {
    const looks = new Set(ROSTER.map((b) => generatePortrait(botPortrait(b)).join('')));
    expect(looks.size).toBeGreaterThanOrEqual(14);
  });
});

describe('walker generator', () => {
  it('makes 12×20 two-frame sprites with full palettes', () => {
    for (const s of specs) {
      const pal = walkerPalette(s);
      for (const f of [0, 1] as const) {
        const sp = walkerSprite(s, f);
        expect(sp).toHaveLength(20);
        for (const row of sp) {
          expect(row).toHaveLength(12);
          for (const ch of row) if (ch !== '.') expect(pal[ch]).toBeDefined();
        }
      }
      expect(walkerSprite(s, 0).join('')).not.toBe(walkerSprite(s, 1).join(''));
    }
  });
});

describe('icons', () => {
  it('are 12×12', () => {
    for (const sp of Object.values(ICONS)) {
      expect(sp).toHaveLength(12);
      for (const row of sp) expect(row).toHaveLength(12);
    }
  });
});
