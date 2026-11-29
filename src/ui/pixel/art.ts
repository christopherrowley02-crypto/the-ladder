import { seeded, type Palette, type Sprite } from './sprite';
import { generatePalette, generatePortrait, type PortraitSpec } from './portraitGen';

export { mix, lighten, darken } from './color';
import { mix, lighten, darken } from './color';

/* ------------------------------------------------------------------ pieces */
// Slots: O outline · F fill · H highlight · S shade · A accent. Base rows are shared.

const BASE = ['..OOOOOOOOO..', '..OHFFFFFSO..', '..OOOOOOOOO..'];

export const PIECE_SPRITES: Record<'p' | 'n' | 'b' | 'r' | 'q' | 'k', Sprite> = {
  p: ['.............', '.............', '.....OOO.....', '....OHFFO....', '....OFFSO....', '.....OOO.....', '.....OFO.....', '....OHFSO....', '....OFFSO....', '...OHFFFSO...', ...BASE],
  r: ['.............', '..OO.OOO.OO..', '..OHOOFOOSO..', '..OHFFFFFSO..', '...OOOOOOO...', '...OHFFFSO...', '...OHFAFSO...', '...OHFFFSO...', '...OHFFFSO...', '..OHFFFFFSO..', ...BASE],
  n: ['.............', '......OO.....', '.....OHFO....', '....OHFFFO...', '...OHFAFFSO..', '..OHFFFFFSO..', '..OFFOOFFSO..', '...OO.OFFSO..', '.....OHFFSO..', '....OHFFFFSO.', ...BASE],
  b: ['......O......', '.....OHO.....', '....OHFAO....', '...OHFASFO...', '...OHAFFSO...', '....OHFSO....', '.....OOO.....', '....OHFSO....', '.....OFO.....', '...OHFFFSO...', ...BASE],
  q: ['..A...A...A..', '..O..OOO..O..', '..OO.OFO.OO..', '..OHOFFFOSO..', '..OHFFFFFSO..', '...OHFFFSO...', '....OHFSO....', '....OHFSO....', '...OHFFFSO...', '..OHFFFFFSO..', ...BASE],
  k: ['......A......', '.....AAA.....', '......A......', '....OOOOO....', '...OHFFFSO...', '...OHFAFSO...', '....OHFSO....', '....OHFSO....', '...OHFFFSO...', '..OHFFFFFSO..', ...BASE],
};

/** A piece palette from one hue: light side (for White) or dark side (for Black). */
export function piecePalette(hue: string, side: 'light' | 'dark', accent?: string): Palette {
  if (side === 'light')
    return { O: darken(hue, 0.78), F: lighten(hue, 0.72), H: lighten(hue, 0.92), S: lighten(hue, 0.42), A: accent ?? hue };
  return { O: darken(hue, 0.88), F: darken(hue, 0.38), H: mix(hue, '#ffffff', 0.12), S: darken(hue, 0.58), A: accent ?? lighten(hue, 0.55) };
}

/** Neutral palettes for the opponent's pieces. */
export const NEUTRAL_LIGHT: Palette = { O: '#22252e', F: '#efe9dc', H: '#ffffff', S: '#c6bda9', A: '#9c8f74' };
export const NEUTRAL_DARK: Palette = { O: '#0d0e12', F: '#3d404b', H: '#666b7a', S: '#272931', A: '#a8adbb' };

/* ------------------------------------------------------------------ portraits */
// Generated procedurally (see portraitGen.ts).

export type { PortraitSpec } from './portraitGen';

export const SKINS = ['#f6d7b8', '#eec39a', '#d9a066', '#b87a4b', '#8d5a36', '#5f3b25'];

export function portraitSprite(spec: PortraitSpec, blink = false): Sprite {
  return generatePortrait(spec, blink);
}

export function portraitPalette(spec: PortraitSpec): Palette {
  return generatePalette(spec);
}

/* ------------------------------------------------------------------ board patterns */

/** Data-URI pixel texture (works on any base colour via translucent overlays). */
export function boardPattern(kind: 'dither' | 'grass' | 'speckle' | 'scan' | 'dots' | 'planks' | 'grid' | 'none', seed = 'x'): string | undefined {
  if (kind === 'none') return undefined;
  const px: string[] = [];
  const N = 16;
  const put = (x: number, y: number, c: string) => px.push(`<rect x='${x}' y='${y}' width='1' height='1' fill='${c}'/>`);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const r = seeded(`${seed}:${x}:${y}`);
      if (kind === 'dither' && (x + y) % 4 === 0 && r < 0.55) put(x, y, 'rgba(0,0,0,0.07)');
      if (kind === 'grass' && r < 0.09) put(x, y, r < 0.045 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)');
      if (kind === 'speckle' && r < 0.12) put(x, y, r < 0.06 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.1)');
      if (kind === 'scan' && y % 4 === 0) put(x, y, 'rgba(255,255,255,0.08)');
      if (kind === 'dots' && x % 8 === 3 && y % 8 === 3) put(x, y, 'rgba(255,255,255,0.35)');
      if (kind === 'planks') {
        if (y === 7 || y === 15) put(x, y, 'rgba(60,30,10,0.22)');
        else if ((y < 7 && x === 5) || (y > 7 && x === 12)) put(x, y, 'rgba(60,30,10,0.18)');
        else if (y === 0 || y === 8) put(x, y, 'rgba(255,255,255,0.12)');
        else if (r < 0.06) put(x, y, 'rgba(60,30,10,0.1)');
      }
      if (kind === 'grid') {
        if (x === 0 || y === 0) put(x, y, 'rgba(62,240,255,0.35)');
        else if (x === 15 || y === 15) put(x, y, 'rgba(255,62,165,0.22)');
        else if (r < 0.015) put(x, y, 'rgba(255,255,255,0.18)');
      }
    }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${N} ${N}' shape-rendering='crispEdges'>${px.join('')}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** A little medal (placement test icon). */
export const MEDAL: Sprite = [
  '.RR......BB.',
  '.RRR....BBB.',
  '..RRR..BBB..',
  '...RRRBBB...',
  '....RRBB....',
  '....OOOO....',
  '..OOGGGGOO..',
  '.OGGHGGGGSO.',
  '.OGHGGGGGSO.',
  '.OGGGGGGGSO.',
  '.OGGGGGGSSO.',
  '..OOSSSSOO..',
  '....OOOO....',
];
export const MEDAL_PALETTE: Palette = { R: '#e0605a', B: '#4ea8f5', O: '#7a5a12', G: '#f2c14e', H: '#fff2b8', S: '#c9962a' };
