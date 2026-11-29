import { compose, seeded, type Palette, type Sprite } from './sprite';

/* ------------------------------------------------------------------ colours */

function hexToRgb(h: string): [number, number, number] {
  const s = h.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
function rgbToHex([r, g, b]: [number, number, number]): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}
/** Mix colour a toward b by t (0..1). */
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}
export const lighten = (c: string, t: number) => mix(c, '#ffffff', t);
export const darken = (c: string, t: number) => mix(c, '#000000', t);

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
// 16×16. Slots: O outline · K skin · k skin shade · E eyes · M mouth · C clothes · c clothes shade
// H hair · h hair shade · A accessory · a accessory shade · X metal/jewel · G lens · B blush

const HEAD: Sprite = [
  '................',
  '................',
  '................',
  '.....OOOOOO.....',
  '....OKKKKKKO....',
  '...OKKKKKKKKO...',
  '...OKKKKKKKKO...',
  '...OKEKKKKEKO...',
  '...OKEKKKKEKO...',
  '...OkBKKKKBkO...',
  '....OkKMMKkO....',
  '.....OkkkkO.....',
  '....OOCCCCOO....',
  '..OOCCCcCCCCOO..',
  '.OCCCCCcCCCCCCO.',
  '.OCCCCCcCCCCCCO.',
];

export const HAIR: Record<string, Sprite> = {
  none: [],
  short: ['................', '................', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '...Hh......hH...', '...H........H...'],
  long: ['................', '................', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '..HHh......hHH..', '..HH........HH..', '..HH........HH..', '..HH........HH..', '..Hh........hH..', '..Hh........hH..', '...h........h...'],
  spiky: ['....H.H..H.H....', '....HHHHHHHH....', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '...Hh......hH...'],
  bun: ['......HHHH......', '.....HhhhhH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '...Hh......hH...'],
  fringe: ['................', '................', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '...HHhHHHHhHH...', '...Hh......hH...'],
  curly: ['................', '....H.HH.HH.....', '...HHHHHHHHHH...', '..HHhHHhHHhHHH..', '..HHHHHHHHHHHH..', '..Hh........hH..', '..Hh........hH..', '...h........h...'],
};

export const ACCESSORY: Record<string, Sprite> = {
  none: [],
  glasses: ['', '', '', '', '', '', '', '....AEAAAAEA....'],
  crown: ['....X..XX..X....', '....AAAAAAAA....', '....AaXaaXaA....'],
  horns: ['..X..........X..', '..XX........XX..', '...XXAAAAAAXX...', '...AAAAAAAAAA...', '...AaaaaaaaaA...'],
  helmet: ['................', '.....AAAAAA.....', '....AAAAAAAA....', '...AAAAAAAAAA...', '...AaaaaaaaaA...', '...A........A...'],
  hood: ['................', '.....AAAAAA.....', '....AAAAAAAA....', '...AAAAAAAAAA...', '..AAa......aAA..', '..Aa........aA..', '..Aa........aA..', '..Aa........aA..', '..Aa........aA..', '..AA........AA..', '...AA......AA...', '....AAA..AAA....'],
  tophat: ['.....AAAAAA.....', '.....AAAAAA.....', '.....AaaaaA.....', '...AAAAAAAAAA...'],
  headband: ['', '', '', '', '...AAAAAAAAAA...'],
  bow: ['', '', '...XX...........', '..XaaX..........', '...XX...........'],
  jester: ['..A..........a..', '..AA........aa..', '...AAAA..aaaa...', '...AAAAAaaaaa...'],
};

export interface PortraitSpec {
  hair: keyof typeof HAIR;
  accessory: keyof typeof ACCESSORY;
  skin: string;
  hairColor: string;
  outfit: string;
  accent: string;
}

export const SKINS = ['#f6d7b8', '#eec39a', '#d9a066', '#b87a4b', '#8d5a36', '#5f3b25'];

export function portraitSprite(spec: PortraitSpec): Sprite {
  // Hood replaces hair; helmets and hats sit over it.
  const hair = spec.accessory === 'hood' ? HAIR.none! : HAIR[spec.hair]!;
  return compose(HEAD, hair, ACCESSORY[spec.accessory]!);
}

export function portraitPalette(spec: PortraitSpec): Palette {
  return {
    O: '#1c1a22',
    K: spec.skin,
    k: darken(spec.skin, 0.16),
    E: '#22202a',
    M: darken(spec.skin, 0.45),
    B: mix(spec.skin, '#e8747c', 0.35),
    C: spec.outfit,
    c: darken(spec.outfit, 0.25),
    H: spec.hairColor,
    h: darken(spec.hairColor, 0.3),
    A: spec.accent,
    a: darken(spec.accent, 0.28),
    X: '#f2c14e',
    G: '#cfe8ff',
  };
}

/* ------------------------------------------------------------------ board patterns */

/** Data-URI pixel texture (works on any base colour via translucent overlays). */
export function boardPattern(kind: 'dither' | 'grass' | 'speckle' | 'scan' | 'dots' | 'none', seed = 'x'): string | undefined {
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
