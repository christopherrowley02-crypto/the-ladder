import type { Palette, Sprite } from './sprite';
import { darken, lighten, mix } from './color';

/**
 * Procedural 24×24 bust portraits.
 *
 * Shapes (face, ears, neck, shoulders, hair styles, accessories) are described as
 * pixel masks; the generator layers them into a region map, then paints it like a
 * pixel artist would: a warm dark outline around the silhouette, light from the top
 * left (rim shade on the right and bottom of every region, a sheen on the hair), eye
 * highlights, blush and a collar trim. `blink` renders the same face with closed eyes.
 *
 * Palette slots: O outline · K/k/L skin base/shade/light · E/e eye/eye shine · b brow
 * M mouth · B blush · C/c clothes · D collar trim · H/h/I hair base/shade/sheen
 * A/a accessory · X/x metal · G lens.
 */
export const W = 24;

export type HairStyle = 'none' | 'short' | 'long' | 'spiky' | 'bun' | 'fringe' | 'curly';
export type AccessoryId = 'none' | 'glasses' | 'crown' | 'horns' | 'helmet' | 'hood' | 'tophat' | 'headband' | 'bow' | 'jester';

export interface PortraitSpec {
  hair: HairStyle;
  accessory: AccessoryId;
  skin: string;
  hairColor: string;
  outfit: string;
  accent: string;
  facial?: 'none' | 'moustache' | 'beard';
}

type Region = 'face' | 'ear' | 'neck' | 'body' | 'collar' | 'hair' | 'acc';
interface Cell {
  r: Region;
  /** Accessory paint slot (A, a, X, G). */
  s?: string;
}

/** Face half-width per row (skin columns 12−hw … 11+hw). */
const FACE_HW: Record<number, number> = { 4: 4, 5: 5, 6: 6, 7: 6, 8: 7, 9: 7, 10: 7, 11: 7, 12: 7, 13: 7, 14: 6, 15: 6, 16: 5, 17: 3 };
const BODY_HW: Record<number, number> = { 19: 5, 20: 8, 21: 9, 22: 10, 23: 10 };
const inRow = (hw: number | undefined, x: number) => hw !== undefined && x >= 12 - hw && x <= 11 + hw;
const faceAt = (x: number, y: number) => inRow(FACE_HW[y], x);
/** Hair cap half-width: one wider than the face, rounded at the crown. */
const capHW = (y: number) => (y <= 1 ? 2 : y === 2 ? 4 : y === 3 ? 6 : (FACE_HW[y] ?? 7) + 1);

function hairMask(style: HairStyle, x: number, y: number): 'front' | 'back' | null {
  const cap = (top: number, bottom: number) => y >= top && y <= bottom && inRow(capHW(y), x);
  const sides = (top: number, bottom: number, width: number) => y >= top && y <= bottom && ((x >= 12 - (FACE_HW[y] ?? 7) - 1 && x < 12 - (FACE_HW[y] ?? 7) - 1 + width) || (x <= 11 + (FACE_HW[y] ?? 7) + 1 && x > 11 + (FACE_HW[y] ?? 7) + 1 - width));
  switch (style) {
    case 'none':
      return null;
    case 'short':
      if (cap(2, 6)) return 'front';
      if (y === 7 && inRow(capHW(7), x) && (x <= 10 || x >= 17)) return 'front';
      if (sides(8, 10, 2)) return 'front';
      return null;
    case 'fringe':
      if (cap(2, 8)) return 'front';
      if (y === 9 && inRow(capHW(9), x) && x % 3 !== 0) return 'front';
      if (sides(9, 12, 2)) return 'front';
      return null;
    case 'long':
      if (cap(2, 7)) return 'front';
      if (y === 8 && inRow(capHW(8), x) && (x <= 9 || x >= 14)) return 'front';
      if (y === 9 && inRow(capHW(9), x) && (x <= 7 || x >= 16)) return 'front';
      if (y >= 10 && y <= 21 && ((x >= 3 && x <= 5) || (x >= 18 && x <= 20))) return 'front';
      if (y >= 8 && y <= 20 && x >= 3 && x <= 20) return 'back';
      return null;
    case 'spiky': {
      if (cap(3, 7)) return 'front';
      if (y === 8 && inRow(capHW(8), x) && x % 2 === 0) return 'front';
      if (sides(8, 9, 1)) return 'front';
      for (const c of [5, 8, 11, 14, 17]) {
        const tall = c === 8 || c === 14 ? 0 : 1;
        if (y === 2 && x >= c - 1 && x <= c + 1) return 'front';
        if (y === 1 && x >= c && x <= c + 1 - tall) return 'front';
        if (y === 0 && tall === 0 && x === c) return 'front';
      }
      return null;
    }
    case 'bun':
      if ((x - 11.5) ** 2 + (y - 1.6) ** 2 <= 6.5) return 'front';
      if (cap(3, 6)) return 'front';
      if (y === 7 && inRow(capHW(7), x) && (x <= 7 || x >= 16)) return 'front';
      if (sides(8, 10, 1)) return 'front';
      return null;
    case 'curly': {
      const hw = y <= 1 ? 4 : y === 2 ? 7 : y <= 9 ? (FACE_HW[y] ?? 7) + 2 : 9;
      if (y >= 1 && y <= 7 && inRow(hw, x)) return (y === 1 && x % 3 === 0) ? null : 'front';
      if (y === 8 && inRow(hw, x) && (x <= 8 || x >= 15 || x % 2 === 1)) return 'front';
      if (y >= 9 && y <= 15 && inRow(hw, x) && (x <= 4 || x >= 19)) return 'front';
      if (y >= 9 && y <= 14 && x >= 3 && x <= 20) return 'back';
      return null;
    }
  }
}

/** Accessory paint at (x, y): front layer, back layer (hood) or nothing. */
function accMask(acc: AccessoryId, x: number, y: number): { layer: 'front' | 'back'; s: string } | null {
  const m = 23 - x; // mirrored x
  switch (acc) {
    case 'none':
      return null;
    case 'glasses': {
      const box = (x0: number) => x >= x0 && x <= x0 + 4 && y >= 10 && y <= 13;
      const edge = (x0: number) => x === x0 || x === x0 + 4 || y === 10 || y === 13;
      for (const x0 of [6, 13]) if (box(x0)) return { layer: 'front', s: edge(x0) ? 'A' : 'G' };
      if (y === 11 && (x === 11 || x === 12)) return { layer: 'front', s: 'A' };
      return null;
    }
    case 'crown':
      if ((y === 3 || y === 4) && x >= 7 && x <= 16) return { layer: 'front', s: y === 3 && (x === 8 || x === 15 || x === 11 || x === 12) ? 'A' : 'X' };
      if (y === 2 && [7, 9, 11, 12, 14, 16].includes(x)) return { layer: 'front', s: 'X' };
      if (y === 1 && [7, 11, 12, 16].includes(x)) return { layer: 'front', s: 'X' };
      return null;
    case 'horns': {
      const horn: Array<[number, number, string]> = [[7, 4, 'A'], [6, 4, 'A'], [5, 4, 'A'], [6, 3, 'A'], [5, 3, 'A'], [4, 3, 'A'], [5, 2, 'A'], [4, 2, 'A'], [3, 2, 'X'], [4, 1, 'X'], [3, 1, 'X'], [3, 0, 'X']];
      for (const [hx, hy, s] of horn) if (y === hy && (x === hx || m === hx)) return { layer: 'front', s };
      return null;
    }
    case 'helmet':
      if (y >= 1 && y <= 8 && inRow(y === 1 ? 4 : y === 2 ? 6 : capHW(y), x)) return { layer: 'front', s: y === 8 ? 'X' : (y === 5 && (x === 6 || x === 17)) || (y === 2 && (x === 11 || x === 12)) ? 'X' : 'A' };
      return null;
    case 'hood': {
      const hw = y <= 1 ? 5 : y === 2 ? 7 : y <= 18 ? Math.max((FACE_HW[y] ?? 4) + 3, 7) : (BODY_HW[y] ?? 10) + 1;
      if (y >= 1 && inRow(hw, x)) {
        if (y <= 7 && faceAt(x, y)) return { layer: 'front', s: y === 7 ? 'a' : 'A' };
        if (y >= 19) return { layer: 'front', s: (x === 11 || x === 12) && y <= 21 ? 'a' : 'A' };
        return { layer: 'back', s: 'A' };
      }
      return null;
    }
    case 'tophat':
      if (y <= 4 && x >= 7 && x <= 16) return { layer: 'front', s: y === 3 ? 'X' : 'A' };
      if (y === 5 && x >= 4 && x <= 19) return { layer: 'front', s: 'A' };
      return null;
    case 'headband':
      if (y === 7 && inRow(capHW(7), x)) return { layer: 'front', s: 'A' };
      if ((x === 20 && y >= 7 && y <= 9) || (x === 21 && (y === 8 || y === 10))) return { layer: 'front', s: 'a' };
      return null;
    case 'bow': {
      const loop = (x0: number) => x >= x0 && x <= x0 + 2 && y >= 1 && y <= 4 && !((y === 1 || y === 4) && x === (x0 === 14 ? 14 : 20));
      if (x === 17 && (y === 2 || y === 3)) return { layer: 'front', s: 'X' };
      if (loop(14) || loop(18)) return { layer: 'front', s: y === 4 || x === 16 || x === 18 ? 'a' : 'A' };
      return null;
    }
    case 'jester': {
      if (y === 6 && x >= 5 && x <= 18) return { layer: 'front', s: 'X' };
      if (y >= 2 && y <= 5 && x >= 6 && x <= 17) return { layer: 'front', s: x <= 11 ? 'A' : 'a' };
      const tipL: Array<[number, number]> = [[5, 2], [4, 2], [4, 3], [3, 3], [3, 4], [2, 5], [5, 3], [5, 4], [5, 5]];
      for (const [tx, ty] of tipL) if (y === ty && x === tx) return { layer: 'front', s: 'A' };
      for (const [tx, ty] of tipL) if (y === ty && m === tx) return { layer: 'front', s: 'a' };
      if (y === 6 && (x === 2 || m === 2)) return { layer: 'front', s: 'X' };
      return null;
    }
  }
}

function regionMap(spec: PortraitSpec): Array<Array<Cell | null>> {
  const g: Array<Array<Cell | null>> = Array.from({ length: W }, () => new Array<Cell | null>(W).fill(null));
  const set = (x: number, y: number, c: Cell) => {
    if (x >= 0 && x < W && y >= 0 && y < W) g[y]![x] = c;
  };
  const hair: HairStyle = spec.accessory === 'hood' || spec.accessory === 'helmet' ? 'none' : spec.hair;
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      const a = accMask(spec.accessory, x, y);
      if (a?.layer === 'back') set(x, y, { r: 'acc', s: a.s });
      if (hairMask(hair, x, y) === 'back') set(x, y, { r: 'hair' });
    }
  for (let y = 17; y <= 20; y++) for (let x = 10; x <= 13; x++) set(x, y, { r: 'neck' });
  for (let y = 19; y < W; y++)
    for (let x = 0; x < W; x++) {
      if (!inRow(BODY_HW[y], x)) continue;
      const vNeck = (y === 19 && x >= 10 && x <= 13) || (y === 20 && x >= 11 && x <= 12);
      const trim = (y === 19 && (x === 9 || x === 14)) || (y === 20 && (x === 10 || x === 13)) || (y === 21 && (x === 11 || x === 12));
      if (!vNeck) set(x, y, { r: trim ? 'collar' : 'body' });
    }
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (faceAt(x, y)) set(x, y, { r: 'face' });
  for (let y = 11; y <= 13; y++) {
    set(4, y, { r: 'ear' });
    set(19, y, { r: 'ear' });
  }
  if (spec.facial === 'beard') {
    for (let y = 14; y <= 17; y++) for (let x = 0; x < W; x++) if (faceAt(x, y) && (x <= 9 || x >= 14 || y >= 16)) set(x, y, { r: 'hair' });
    for (let x = 9; x <= 14; x++) set(x, 18, { r: 'hair' });
    for (let x = 10; x <= 13; x++) set(x, 14, { r: 'hair' });
  } else if (spec.facial === 'moustache') {
    for (let x = 9; x <= 14; x++) set(x, 14, { r: 'hair' });
  }
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      if (hairMask(hair, x, y) === 'front') set(x, y, { r: 'hair' });
      const a = accMask(spec.accessory, x, y);
      if (a?.layer === 'front') set(x, y, { r: 'acc', s: a.s });
    }
  return g;
}

const memo = new Map<string, Sprite>();

/** The portrait as sprite rows (memoised per spec). */
export function generatePortrait(spec: PortraitSpec, blink = false): Sprite {
  const key = `${spec.hair}|${spec.accessory}|${spec.facial ?? 'none'}|${blink}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const g = regionMap(spec);
  const at = (x: number, y: number) => (x >= 0 && x < W && y >= 0 && y < W ? g[y]![x] : null);
  const is = (x: number, y: number, ...r: Region[]) => {
    const c = at(x, y);
    return !!c && r.includes(c.r);
  };
  const out: string[][] = Array.from({ length: W }, () => new Array<string>(W).fill('.'));
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      const c = g[y]![x];
      if (!c) continue;
      let ch = '.';
      switch (c.r) {
        case 'face':
        case 'ear': {
          const skinish = (xx: number, yy: number) => is(xx, yy, 'face', 'ear');
          ch = 'K';
          if (!skinish(x + 1, y) || (y >= 8 && !skinish(x + 2, y) && c.r === 'face') || !skinish(x, y + 1)) ch = 'k';
          if (is(x, y - 1, 'hair', 'acc')) ch = 'k';
          if (c.r === 'face' && y >= 8 && y <= 10 && !skinish(x - 1, y) && ch === 'K') ch = 'L';
          break;
        }
        case 'neck':
          ch = y === 17 ? 'k' : 'K';
          if (y >= 18) ch = 'k';
          break;
        case 'body':
          ch = !is(x + 1, y, 'body', 'collar') || x >= 16 ? 'c' : 'C';
          if (y >= 21 && (x === 6 || x === 17)) ch = 'c';
          break;
        case 'collar':
          ch = 'D';
          break;
        case 'hair': {
          ch = 'H';
          if (!is(x + 1, y, 'hair') || !is(x, y + 1, 'hair', 'acc')) ch = 'h';
          if (!is(x, y - 1, 'hair', 'acc') && x <= 12 && x >= 5 && ch === 'H') ch = 'I';
          if (spec.hair === 'curly' && (x * 2 + y * 3) % 7 === 0 && ch === 'H') ch = 'h';
          if (y === 4 && x >= 7 && x <= 9 && ch === 'H') ch = 'I';
          break;
        }
        case 'acc': {
          const s = c.s ?? 'A';
          ch = s;
          if (s === 'A' && (!is(x + 1, y, 'acc') || !is(x, y + 1, 'acc', 'hair')) && spec.accessory !== 'glasses') ch = 'a';
          if (s === 'X' && !is(x + 1, y, 'acc')) ch = 'x';
          break;
        }
      }
      out[y]![x] = ch;
    }
  // Features (only where the face shows).
  const face = (x: number, y: number) => is(x, y, 'face') || at(x, y)?.s === 'G';
  const paint = (x: number, y: number, ch: string) => {
    if (face(x, y)) out[y]![x] = ch;
  };
  for (const ex of [8, 14]) {
    if (blink) {
      paint(ex, 12, 'E');
      paint(ex + 1, 12, 'E');
    } else {
      paint(ex, 11, 'e');
      paint(ex + 1, 11, 'E');
      paint(ex, 12, 'E');
      paint(ex + 1, 12, 'E');
    }
  }
  for (const bx of [7, 8, 9, 14, 15, 16]) if (!is(bx, 8, 'hair', 'acc') || bx === 7 || bx === 16) paint(bx, 9, 'b');
  paint(12, 13, 'k');
  paint(11, 15, 'M');
  paint(12, 15, 'M');
  for (const bx of [7, 8, 15, 16]) paint(bx, 13, 'B');
  // Silhouette outline.
  const filled = (x: number, y: number) => x >= 0 && x < W && y >= 0 && y < W && out[y]![x] !== '.' && out[y]![x] !== 'O';
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++)
      if (out[y]![x] === '.' && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) out[y]![x] = 'O';
  // Bottom edge stays open (the bust continues below the frame).
  const sprite = out.map((r) => r.join(''));
  memo.set(key, sprite);
  return sprite;
}

export function generatePalette(spec: PortraitSpec): Palette {
  const warmDark = '#2a1d1f';
  return {
    O: warmDark,
    K: spec.skin,
    k: mix(darken(spec.skin, 0.18), '#8a3a5a', 0.08),
    L: lighten(spec.skin, 0.22),
    E: '#241a26',
    e: '#ffffff',
    b: darken(spec.hairColor, 0.35),
    M: mix(darken(spec.skin, 0.42), '#a33a3a', 0.35),
    B: mix(spec.skin, '#ef7f88', 0.42),
    C: spec.outfit,
    c: mix(darken(spec.outfit, 0.28), '#2a1a4a', 0.12),
    D: spec.accent,
    H: spec.hairColor,
    h: mix(darken(spec.hairColor, 0.3), '#2a1a4a', 0.1),
    I: lighten(spec.hairColor, 0.28),
    A: spec.accent,
    a: darken(spec.accent, 0.28),
    X: '#f2c14e',
    x: '#b9821c',
    G: '#cfe8ff',
  };
}
