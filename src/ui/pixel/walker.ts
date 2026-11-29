import type { Palette, Sprite } from './sprite';
import type { PortraitSpec } from './portraitGen';
import { darken, lighten, mix } from './color';

/**
 * Tiny 12×20 full-body characters for the pixel scenes, generated from the same
 * spec as the portraits (hair, accessory, facial hair and colours). Two leg frames
 * make a walk cycle. Slots: O outline · K/k skin · E eye · H/h hair · C/c clothes ·
 * D trim · P/p trousers · S shoes · A/a accessory · X metal.
 */
const WW = 12;
const WH = 20;

type Grid = string[][];
const blank = (): Grid => Array.from({ length: WH }, () => new Array<string>(WW).fill('.'));
const span = (g: Grid, y: number, x0: number, x1: number, ch: string) => {
  for (let x = x0; x <= x1; x++) if (y >= 0 && y < WH && x >= 0 && x < WW) g[y]![x] = ch;
};
const dot = (g: Grid, x: number, y: number, ch: string) => span(g, y, x, x, ch);

function body(g: Grid, frame: 0 | 1, spec: PortraitSpec) {
  // Head
  span(g, 4, 3, 8, 'K');
  span(g, 5, 2, 9, 'K');
  span(g, 6, 2, 9, 'K');
  span(g, 7, 2, 9, 'K');
  span(g, 8, 2, 9, 'K');
  span(g, 9, 3, 8, 'K');
  // Torso and arms
  span(g, 10, 3, 8, 'C');
  dot(g, 5, 10, 'D');
  dot(g, 6, 10, 'D');
  for (let y = 11; y <= 14; y++) span(g, y, 2, 9, 'C');
  for (let y = 11; y <= 13; y++) {
    dot(g, 1, y, 'C');
    dot(g, 10, y, 'C');
  }
  dot(g, 1, 14, 'K');
  dot(g, 10, 14, 'K');
  span(g, 14, 2, 9, 'c');
  // Legs
  if (frame === 0) {
    for (let y = 15; y <= 17; y++) {
      span(g, y, 3, 4, 'P');
      span(g, y, 7, 8, 'P');
    }
    span(g, 18, 2, 4, 'S');
    span(g, 18, 7, 9, 'S');
  } else {
    for (let y = 15; y <= 17; y++) span(g, y, 4, 7, 'P');
    span(g, 18, 4, 7, 'S');
  }
  // Hair
  const hair = spec.accessory === 'hood' || spec.accessory === 'helmet' ? 'none' : spec.hair;
  if (hair !== 'none') {
    span(g, 4, 3, 8, 'H');
    span(g, 5, 2, 9, 'H');
    dot(g, 2, 6, 'H');
    dot(g, 9, 6, 'H');
  }
  if (hair === 'fringe') span(g, 6, 2, 9, 'H');
  if (hair === 'long') {
    for (let y = 5; y <= 11; y++) {
      dot(g, 1, y, 'H');
      dot(g, 10, y, 'H');
    }
    for (let y = 6; y <= 8; y++) {
      dot(g, 2, y, 'H');
      dot(g, 9, y, 'H');
    }
  }
  if (hair === 'spiky') {
    for (const x of [3, 5, 7, 8]) dot(g, x, 3, 'H');
    dot(g, 3, 2, 'H');
    dot(g, 7, 2, 'H');
  }
  if (hair === 'bun') {
    span(g, 3, 4, 7, 'H');
    span(g, 2, 5, 6, 'H');
  }
  if (hair === 'curly') {
    span(g, 3, 3, 8, 'H');
    span(g, 4, 2, 9, 'H');
    span(g, 5, 1, 10, 'H');
    for (const y of [6, 7]) {
      dot(g, 1, y, 'H');
      dot(g, 10, y, 'H');
    }
  }
  // Face
  dot(g, 4, 7, 'E');
  dot(g, 7, 7, 'E');
  if (spec.facial === 'beard') {
    span(g, 9, 3, 8, 'H');
    dot(g, 2, 8, 'H');
    dot(g, 9, 8, 'H');
  } else if (spec.facial === 'moustache') span(g, 8, 4, 7, 'H');
  // Accessories
  switch (spec.accessory) {
    case 'crown':
      span(g, 3, 3, 8, 'X');
      for (const x of [3, 5, 6, 8]) dot(g, x, 2, 'X');
      break;
    case 'tophat':
      for (let y = 0; y <= 3; y++) span(g, y, 3, 8, 'A');
      span(g, 2, 3, 8, 'X');
      span(g, 4, 1, 10, 'A');
      break;
    case 'helmet':
      span(g, 3, 3, 8, 'A');
      span(g, 4, 2, 9, 'A');
      span(g, 5, 2, 9, 'A');
      span(g, 6, 2, 9, 'X');
      break;
    case 'hood':
      span(g, 3, 3, 8, 'A');
      span(g, 4, 2, 9, 'A');
      span(g, 5, 1, 10, 'A');
      for (let y = 6; y <= 10; y++) {
        dot(g, 1, y, 'A');
        dot(g, 10, y, 'A');
      }
      dot(g, 2, 6, 'A');
      dot(g, 9, 6, 'A');
      break;
    case 'horns':
      dot(g, 2, 3, 'A');
      dot(g, 9, 3, 'A');
      dot(g, 1, 2, 'X');
      dot(g, 10, 2, 'X');
      break;
    case 'headband':
      span(g, 6, 2, 9, 'A');
      dot(g, 10, 6, 'a');
      dot(g, 10, 7, 'a');
      break;
    case 'bow':
      dot(g, 7, 3, 'A');
      dot(g, 9, 3, 'A');
      span(g, 4, 7, 9, 'A');
      dot(g, 8, 4, 'X');
      break;
    case 'glasses':
      span(g, 7, 3, 8, 'A');
      dot(g, 4, 7, 'E');
      dot(g, 7, 7, 'E');
      break;
    case 'jester':
      span(g, 5, 2, 9, 'X');
      span(g, 3, 3, 5, 'A');
      span(g, 4, 3, 5, 'A');
      span(g, 3, 6, 8, 'a');
      span(g, 4, 6, 8, 'a');
      dot(g, 2, 2, 'A');
      dot(g, 9, 2, 'a');
      dot(g, 1, 1, 'X');
      dot(g, 10, 1, 'X');
      break;
    default:
      break;
  }
}

function shadeAndOutline(g: Grid): Sprite {
  const out = g.map((r) => [...r]);
  const base: Record<string, string> = { K: 'k', H: 'h', C: 'c', P: 'p', A: 'a' };
  for (let y = 0; y < WH; y++)
    for (let x = 0; x < WW; x++) {
      const ch = g[y]![x]!;
      const shade = base[ch];
      if (shade && g[y]![x + 1] !== ch && x >= 6) out[y]![x] = shade;
    }
  const filled = (x: number, y: number) => x >= 0 && x < WW && y >= 0 && y < WH && out[y]![x] !== '.' && out[y]![x] !== 'O';
  for (let y = 0; y < WH; y++)
    for (let x = 0; x < WW; x++) if (out[y]![x] === '.' && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) out[y]![x] = 'O';
  return out.map((r) => r.join(''));
}

const cache = new Map<string, Sprite>();

/** Walk-cycle frame 0 (stride) or 1 (passing). */
export function walkerSprite(spec: PortraitSpec, frame: 0 | 1 = 0): Sprite {
  const key = `${spec.hair}|${spec.accessory}|${spec.facial ?? ''}|${frame}`;
  let s = cache.get(key);
  if (!s) {
    const g = blank();
    body(g, frame, spec);
    s = shadeAndOutline(g);
    cache.set(key, s);
  }
  return s;
}

export function walkerPalette(spec: PortraitSpec): Palette {
  const trousers = mix(darken(spec.outfit, 0.5), '#2b2a40', 0.5);
  return {
    O: '#21171c',
    K: spec.skin,
    k: darken(spec.skin, 0.15),
    E: '#21171c',
    H: spec.hairColor,
    h: darken(spec.hairColor, 0.28),
    C: spec.outfit,
    c: darken(spec.outfit, 0.25),
    D: spec.accent,
    P: trousers,
    p: darken(trousers, 0.25),
    S: '#3a2a22',
    A: spec.accent,
    a: darken(spec.accent, 0.25),
    X: '#f2c14e',
    G: lighten('#9fd3ff', 0.3),
  };
}
