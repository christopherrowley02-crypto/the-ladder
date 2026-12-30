import { seeded, type Palette, type Sprite } from './sprite';
import { walkerPalette, walkerSprite } from './walker';
import type { PortraitSpec } from './portraitGen';
import { mix } from './color';
import { parseColor, type RGBA } from './png';

/**
 * The pixel-art backdrops as pure data: a 160×64 scene is built once (buildScene) and
 * painted into an RGBA buffer for any moment in time (drawScene). See Scene.tsx for the
 * canvas that shows it.
 */
export const SW = 160;
export const SH = 64;
export type SceneKind = 'valley' | 'city';
export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';

export function timeOfDay(d = new Date()): TimeOfDay {
  const h = d.getHours();
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 17) return 'day';
  if (h >= 17 && h < 20) return 'dusk';
  return 'night';
}

interface Pixel {
  x: number;
  y: number;
  c: RGBA;
}

class Buf {
  px: string[] = new Array<string>(SW * SH).fill('');
  set(x: number, y: number, c: string) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && x < SW && y >= 0 && y < SH) this.px[y * SW + x] = c;
  }
  rect(x0: number, y0: number, w: number, h: number, c: string) {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.set(x, y, c);
  }
  disc(cx: number, cy: number, r: number, c: string, rim?: string) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= r) this.set(x, y, rim && d > r - 1 ? rim : c);
      }
  }
  /** The filled pixels, ready to blend. */
  list(): Pixel[] {
    const out: Pixel[] = [];
    this.px.forEach((c, i) => {
      if (c) out.push({ x: i % SW, y: Math.floor(i / SW), c: parseColor(c) });
    });
    return out;
  }
}

/** Vertical sky bands with 2-row checker dithering between them. */
function sky(b: Buf, bands: string[], height = SH) {
  const step = height / bands.length;
  for (let y = 0; y < height; y++) {
    const i = Math.min(bands.length - 1, Math.floor(y / step));
    const into = y - i * step;
    for (let x = 0; x < SW; x++) {
      let c = bands[i]!;
      if (i < bands.length - 1 && into >= step - 2 && (x + y) % 2 === 0) c = bands[i + 1]!;
      b.set(x, y, c);
    }
  }
}

const VALLEY: Record<TimeOfDay, { sky: string[]; far: string; hill: string; hillTop: string; grass: string; grassDark: string; tree: string; treeLight: string; cloud: string; cloudShade: string }> = {
  dawn: { sky: ['#5d63a8', '#9c7fb8', '#e59aa0', '#f6c79a'], far: '#8d82b8', hill: '#6f9a6a', hillTop: '#8fb87a', grass: '#79ad5a', grassDark: '#5f9048', tree: '#3f7048', treeLight: '#5f9a5a', cloud: '#fbe1d6', cloudShade: '#e3b0b8' },
  day: { sky: ['#6fbbe8', '#8ccbef', '#acdbf2', '#cdeaf1'], far: '#8bb3c8', hill: '#62ad55', hillTop: '#86cc66', grass: '#6cbf55', grassDark: '#55a044', tree: '#2f7a3e', treeLight: '#4ea35a', cloud: '#ffffff', cloudShade: '#dbe7f2' },
  dusk: { sky: ['#36336e', '#7a4b85', '#d46d6a', '#f0a868'], far: '#6c5590', hill: '#4f7a55', hillTop: '#6f9a5e', grass: '#5f8f4a', grassDark: '#4a7640', tree: '#2c5a3a', treeLight: '#447a4a', cloud: '#f5b8a0', cloudShade: '#c98a92' },
  night: { sky: ['#0b1029', '#141c44', '#1d295c', '#273670'], far: '#1c2650', hill: '#1d3a3c', hillTop: '#2a4f4a', grass: '#244a3a', grassDark: '#1b3a2f', tree: '#122a28', treeLight: '#1f3f38', cloud: '#3a4678', cloudShade: '#2c365f' },
};

/** Static valley layer + where things stand. */
function valley(t: TimeOfDay, seed: string): Buf {
  const P = VALLEY[t];
  const b = new Buf();
  sky(b, P.sky, 52);
  // Sun / moon
  if (t === 'day') b.disc(104, 10, 6, '#fff3b0', '#ffe27a');
  if (t === 'dawn') b.disc(30, 38, 8, '#ffd8a0', '#ffc070');
  if (t === 'dusk') b.disc(100, 38, 8, '#ffb070', '#ff8a5a');
  if (t === 'night') {
    b.disc(106, 11, 5, '#f3efd8');
    b.disc(108, 10, 4, P.sky[0]!);
  }
  // Far mountains
  for (let x = 0; x < SW; x++) {
    const top = Math.round(33 + 5 * Math.sin(x * 0.045 + 1) + 3 * Math.sin(x * 0.13));
    for (let y = top; y < SH; y++) b.set(x, y, y === top && t !== 'night' ? mix(P.far, '#ffffff', 0.25) : P.far);
  }
  // Near hills
  const hillTop = (x: number) => Math.round(45 + 3 * Math.sin(x * 0.06 + 2) + 2 * Math.sin(x * 0.17));
  for (let x = 0; x < SW; x++) {
    const top = hillTop(x);
    for (let y = top; y < SH; y++) b.set(x, y, y <= top + 1 ? P.hillTop : P.hill);
  }
  // Trees along the hills
  for (let i = 0; i < 9; i++) {
    const x = Math.round(44 + seeded(seed, i) * 64 + (i % 3) * 3);
    if (x > 108) continue;
    const y = hillTop(x) - 1;
    b.rect(x, y - 2, 1, 3, '#5a3a22');
    b.disc(x + 0.5, y - 5, 3.2, P.tree);
    b.set(x - 1, y - 7, P.treeLight);
    b.set(x, y - 7, P.treeLight);
    b.set(x - 2, y - 6, P.treeLight);
  }
  // Ground
  for (let y = 54; y < SH; y++) for (let x = 0; x < SW; x++) b.set(x, y, y === 54 || (y === 55 && x % 2 === 0) ? P.grass : (x * 7 + y * 3) % 11 === 0 ? P.grassDark : P.grass);
  // Path to the ladder
  for (let x = 40; x < 128; x++) {
    const w = 2 + ((x >> 3) % 2);
    for (let y = 59; y < 59 + w && y < SH; y++) b.set(x, y, t === 'night' ? '#3a3a3a' : '#c9a46a');
  }
  // Flowers
  if (t !== 'night')
    for (let i = 0; i < 26; i++) {
      const x = Math.floor(seeded(seed, 40 + i) * SW);
      const y = 56 + Math.floor(seeded(seed, 80 + i) * 7);
      if (y >= 59 && y <= 61 && x >= 40 && x < 128) continue;
      b.set(x, y, ['#ffd1e1', '#fff3b0', '#ffffff', '#ff9aa8'][i % 4]!);
    }
  // Cabin (left)
  const cx = 8;
  b.rect(cx, 44, 26, 12, '#a8683a');
  for (let y = 45; y < 56; y += 3) b.rect(cx, y, 26, 1, '#8a5530');
  for (let i = 0; i < 9; i++) b.rect(cx - 2 + i, 43 - i, 30 - 2 * i, 1, i === 0 ? '#5a2a20' : '#9a3f2e');
  b.rect(cx + 18, 30, 3, 6, '#6a6a72');
  b.rect(cx + 4, 48, 6, 8, '#5a3420');
  b.set(cx + 8, 52, '#f2c14e');
  b.rect(cx + 15, 47, 7, 5, '#3a2418');
  b.rect(cx + 16, 48, 5, 3, t === 'night' || t === 'dusk' ? '#ffd27a' : '#9fd3ff');
  b.rect(cx + 18, 48, 1, 3, '#3a2418');
  // The ladder (right), rising out of view
  const lx = 128;
  for (let y = 0; y < 60; y++) {
    b.set(lx, y, '#5a3a1e');
    b.set(lx + 1, y, '#8a5a2b');
    b.set(lx + 8, y, '#5a3a1e');
    b.set(lx + 9, y, '#8a5a2b');
    if (y % 5 === 2) for (let x = lx + 2; x < lx + 8; x++) b.set(x, y, y % 10 === 2 ? '#b07a3e' : '#a06a34');
  }
  return b;
}

const CITY_WINDOWS = ['#3ef0ff', '#ff3ea5', '#ffcf5a', '#b28cff'];

function city(seed: string): Buf {
  const b = new Buf();
  sky(b, ['#08040f', '#140826', '#240c3d', '#3a1150'], 48);
  b.disc(40, 20, 12, '#f6d6ff', '#ff9ad6');
  for (let y = 22; y < 34; y += 3) b.rect(26, y, 28, 1, '#3a1150');
  // Far skyline
  let x = 0;
  let i = 0;
  while (x < SW) {
    const w = 6 + Math.floor(seeded(seed, i) * 10);
    const h = 14 + Math.floor(seeded(seed, i + 100) * 18);
    b.rect(x, 48 - h + 6, w, h + 10, '#1d0f36');
    for (let wy = 48 - h + 8; wy < 50; wy += 3) for (let wx = x + 1; wx < x + w - 1; wx += 2) if (seeded(seed, wx * 97 + wy) < 0.12) b.set(wx, wy, '#4a2a70');
    x += w + 1;
    i++;
  }
  // Mid skyline with lit windows
  x = -3;
  while (x < SW) {
    const w = 10 + Math.floor(seeded(seed, i) * 12);
    const h = 10 + Math.floor(seeded(seed, i + 200) * 22);
    const top = 54 - h;
    b.rect(x, top, w, h + 2, '#120822');
    b.rect(x, top, w, 1, '#2a1650');
    for (let wy = top + 2; wy < 52; wy += 3)
      for (let wx = x + 2; wx < x + w - 2; wx += 3) {
        const r = seeded(seed, wx * 31 + wy * 7);
        if (r < 0.32) b.rect(wx, wy, 2, 1, CITY_WINDOWS[Math.floor(r * 100) % CITY_WINDOWS.length]!);
      }
    x += w + 2;
    i++;
  }
  // Rooftop foreground
  b.rect(0, 54, SW, 10, '#0a0612');
  b.rect(0, 54, SW, 1, '#ff3ea5');
  b.rect(0, 55, SW, 1, '#5a1a4a');
  // Water tank
  b.rect(14, 40, 12, 9, '#2a1a3a');
  b.rect(14, 40, 12, 1, '#4a2a5a');
  for (let k = 15; k < 26; k += 3) b.rect(k, 41, 1, 8, '#1a0f28');
  b.rect(15, 49, 1, 5, '#2a1a3a');
  b.rect(24, 49, 1, 5, '#2a1a3a');
  // Antenna
  b.rect(60, 36, 1, 18, '#3a2a5a');
  b.rect(57, 42, 7, 1, '#3a2a5a');
  // Fire-escape ladder (right)
  const lx = 128;
  for (let y = 0; y < 55; y++) {
    b.set(lx, y, '#6a4a9a');
    b.set(lx + 8, y, '#6a4a9a');
    b.set(lx + 9, y, '#3a2a5a');
    if (y % 5 === 2) for (let xx = lx + 1; xx < lx + 8; xx++) b.set(xx, y, '#8a6ac0');
  }
  return b;
}

/* ------------------------------------------------------------------ moving parts */

function cloudPixels(seed: string, fill: string, shade: string): Pixel[] {
  const b = new Buf();
  for (let k = 0; k < 3; k++) {
    const cx = 20 + k * 55 + seeded(seed, 300 + k) * 20;
    const cy = 8 + seeded(seed, 310 + k) * 12;
    for (const [dx, r] of [
      [0, 4],
      [5, 5],
      [10, 3.5],
    ] as const) {
      b.disc(cx + dx, cy, r, fill);
      for (let x = Math.floor(cx + dx - r); x <= cx + dx + r; x++) b.set(x, cy + 1, shade);
    }
    for (let x = Math.floor(cx - 4); x <= cx + 13; x++) b.set(x, cy + 2, shade);
  }
  return b.list();
}

function starPixels(seed: string): { steady: Pixel[]; twinkle: Pixel[] } {
  const steady: Pixel[] = [];
  const twinkle: Pixel[] = [];
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(seeded(seed, 500 + i) * SW);
    const y = Math.floor(seeded(seed, 600 + i) * 22);
    if (x > 96 && x < 116 && y < 20) continue; // keep the moon clear
    (i % 4 === 0 ? twinkle : steady).push({ x, y, c: parseColor(i % 7 === 0 ? '#fff3b0' : '#e8ecff') });
  }
  return { steady, twinkle };
}

function spritePixels(sprite: Sprite, palette: Palette): Pixel[] {
  const out: Pixel[] = [];
  sprite.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = palette[row[x]!];
      if (row[x] !== '.' && c) out.push({ x, y, c: parseColor(c) });
    }
  });
  return out;
}

export interface SceneSpec {
  kind: SceneKind;
  time: TimeOfDay;
  seed: string;
  you?: PortraitSpec | undefined;
  opponent?: PortraitSpec | undefined;
  /** Face-off: you and the opponent either side of a little chess table. */
  duel?: boolean | undefined;
}

interface Actor {
  frames: Pixel[][];
  x: number;
  y: number;
  /** Paces back and forth; otherwise idles with a small bob. */
  walks: boolean;
  late: boolean;
}

export interface Scene {
  spec: SceneSpec;
  /** Everything that never moves, as opaque RGBA. */
  base: Uint8ClampedArray;
  twinkle: Pixel[];
  clouds: Pixel[];
  rain: Array<{ x: number; y: number }>;
  actors: Actor[];
}

/** Blend one pixel (0–1 alpha on top of the colour's own); outside the frame is ignored. */
function blend(out: Uint8ClampedArray, x: number, y: number, c: RGBA, alpha = 1): void {
  if (x < 0 || x >= SW || y < 0 || y >= SH) return;
  const i = (y * SW + x) * 4;
  const a = (c[3] / 255) * alpha;
  out[i] = out[i]! + (c[0] - out[i]!) * a;
  out[i + 1] = out[i + 1]! + (c[1] - out[i + 1]!) * a;
  out[i + 2] = out[i + 2]! + (c[2] - out[i + 2]!) * a;
}

function block(out: Uint8ClampedArray, x: number, y: number, w: number, h: number, c: RGBA, alpha = 1): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) blend(out, xx, yy, c, alpha);
}

/** The slow part, done once per scene. */
export function buildScene(spec: SceneSpec): Scene {
  const { kind, time: t, seed, you, opponent, duel } = spec;
  const isCity = kind === 'city';
  const buf = isCity ? city(seed) : valley(t, seed);
  if (duel) {
    // A small table with a chessboard on it.
    const x = 72;
    const y = isCity ? 47 : 52;
    buf.rect(x, y, 20, 2, '#8a5530');
    buf.rect(x, y + 2, 20, 1, '#5a3219');
    buf.rect(x + 2, y + 3, 2, 5, '#5a3219');
    buf.rect(x + 16, y + 3, 2, 5, '#5a3219');
    for (let i = 0; i < 8; i++) buf.rect(x + 2 + i * 2, y - 1, 2, 1, i % 2 ? '#4a2c17' : '#f3e2b8');
    buf.rect(x + 5, y - 4, 1, 3, '#f3e2b8');
    buf.rect(x + 14, y - 4, 1, 3, '#2a1d1f');
  }
  const base = new Uint8ClampedArray(SW * SH * 4);
  buf.px.forEach((c, i) => base.set(c ? parseColor(c) : [0, 0, 0, 255], i * 4));
  const stars = isCity || t === 'night' || t === 'dawn' ? starPixels(seed) : { steady: [], twinkle: [] };
  for (const s of stars.steady) blend(base, s.x, s.y, s.c, isCity ? 0.6 : 1);

  const actors: Actor[] = [];
  const add = (p: PortraitSpec, x: number, y: number, walks: boolean, late = false) => {
    const pal = walkerPalette(p);
    actors.push({ frames: ([0, 1] as const).map((f) => spritePixels(walkerSprite(p, f), pal)), x, y, walks, late });
  };
  const ground = isCity ? 36 : 41;
  if (duel) {
    if (you) add(you, 56, ground, false);
    if (opponent) add(opponent, 94, ground, false, true);
  } else {
    if (opponent) add(opponent, 127, isCity ? 14 : 16, false);
    if (you) add(you, isCity ? 70 : 76, ground, true);
  }
  return {
    spec,
    base,
    twinkle: stars.twinkle,
    clouds: !isCity && t !== 'night' ? cloudPixels(seed, VALLEY[t].cloud, VALLEY[t].cloudShade) : [],
    rain: isCity ? Array.from({ length: 70 }, (_, i) => ({ x: Math.floor(seeded(seed, 700 + i) * (SW + 10)), y: Math.floor(seeded(seed, 800 + i) * SH) })) : [],
    actors,
  };
}

const SIGNS = [
  { x: 70, y: 30, w: 10, h: 2, c: parseColor('#ff3ea5'), period: 4000, phase: 0 },
  { x: 96, y: 24, w: 2, h: 9, c: parseColor('#3ef0ff'), period: 5300, phase: 2000 },
  { x: 104, y: 38, w: 8, h: 2, c: parseColor('#ffcf5a'), period: 3100, phase: 1000 },
];
const RAIN = parseColor('rgba(170,200,255,0.4)');
const FIREFLY = parseColor('#fff27a');
const BEACON = parseColor('#ff4d4d');
const frac = (ms: number, period: number) => (((ms % period) + period) % period) / period;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Paint the scene at time `ms` into a 160×64 RGBA buffer. Cheap: a copy plus a few hundred pixels. */
export function drawScene(s: Scene, ms: number, out: Uint8ClampedArray): void {
  const { kind, time } = s.spec;
  out.set(s.base);
  s.twinkle.forEach((p, i) => blend(out, p.x, p.y, p.c, (frac(ms + i * 370, 2600) < 0.6 ? 1 : 0.15) * (kind === 'city' ? 0.6 : 1)));
  if (s.clouds.length) {
    const dx = Math.floor(frac(ms, 120_000) * SW);
    for (const p of s.clouds) blend(out, (p.x + dx) % SW, p.y, p.c);
  }
  if (kind === 'valley') {
    const smoke = parseColor(time === 'night' ? '#4a5070' : '#e8e8ee');
    for (let k = 0; k < 3; k++) {
      const p = frac(ms - k * 1200, 3600);
      block(out, Math.round(27 + 4 * p), Math.round(27 - 12 * p), 2, 2, smoke, 0.85 * (1 - p));
    }
  } else {
    for (const g of SIGNS) {
      const f = frac(ms + g.phase, g.period);
      const on = f >= 0.71 && f < 0.74 ? 0.25 : 1;
      block(out, g.x - 2, g.y - 2, g.w + 4, g.h + 4, g.c, 0.12 * on);
      block(out, g.x - 1, g.y - 1, g.w + 2, g.h + 2, g.c, 0.22 * on);
      block(out, g.x, g.y, g.w, g.h, g.c, on);
    }
    blend(out, 60, 35, BEACON, frac(ms, 1400) < 0.6 ? 1 : 0.15);
  }
  for (const a of s.actors) {
    let x = a.x;
    let y = a.y;
    let flip = false;
    let frame = 0;
    if (a.walks) {
      const f = frac(ms, 14_000);
      x -= Math.round(36 * (f < 0.44 ? f / 0.44 : f < 0.5 ? 1 : f < 0.94 ? 1 - (f - 0.5) / 0.44 : 0));
      flip = f >= 0.44 && f < 0.94;
      frame = frac(ms, 500) < 0.5 ? 0 : 1;
    } else if (frac(ms + (a.late ? 800 : 0), 1600) >= 0.5) y -= 1;
    for (const p of a.frames[frame]!) blend(out, x + (flip ? 11 - p.x : p.x), y + p.y, p.c);
  }
  if (kind === 'valley' && (time === 'night' || time === 'dusk'))
    for (let k = 0; k < 6; k++) {
      const f = frac(ms + [0, 1000, 2500, 3200, 600, 4000][k]!, 10_000) * 2;
      const p = f < 1 ? f : 2 - f; // there and back
      const [dx, dy] = p < 0.6 ? [6 * (p / 0.6), -4 * (p / 0.6)] : [lerp(6, -3, (p - 0.6) / 0.4), lerp(-4, -7, (p - 0.6) / 0.4)];
      const alpha = p < 0.3 ? lerp(0.2, 1, p / 0.3) : p < 0.6 ? lerp(1, 0.4, (p - 0.3) / 0.3) : lerp(0.4, 1, (p - 0.6) / 0.4);
      blend(out, Math.round(40 + k * 15 + dx), Math.round(47 + (k % 3) * 3 + dy), FIREFLY, alpha);
    }
  if (s.rain.length) {
    const dy = Math.floor(frac(ms, 700) * SH);
    for (const r of s.rain) for (let k = 0; k < 3; k++) blend(out, r.x - k, (r.y + k + dy) % SH, RAIN);
  }
}
