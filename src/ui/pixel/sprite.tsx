import { memo } from 'react';
import { pngDataUrl } from './png';

/**
 * Tiny pixel-art engine. A sprite is rows of characters; each character is a palette
 * slot ('.' = transparent). Sprites are drawn as small PNGs scaled with
 * image-rendering: pixelated, so each one is a single cheap element at any size.
 */
export type Sprite = readonly string[];
export type Palette = Record<string, string>;

export function spriteRects(sprite: Sprite, palette: Palette): Array<{ x: number; y: number; w: number; fill: string }> {
  const out: Array<{ x: number; y: number; w: number; fill: string }> = [];
  sprite.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x]!;
      const fill = palette[ch];
      if (ch === '.' || !fill) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w++;
      out.push({ x, y, w, fill });
      x += w;
    }
  });
  return out;
}

export function spriteSize(sprite: Sprite): { w: number; h: number } {
  return { w: Math.max(...sprite.map((r) => r.length)), h: sprite.length };
}

/** Layer sprites: later layers paint over earlier ones (non-'.' characters win). */
export function compose(...layers: Sprite[]): Sprite {
  const h = Math.max(...layers.map((l) => l.length));
  const w = Math.max(...layers.flatMap((l) => l.map((r) => r.length)));
  const rows: string[] = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) {
      let ch = '.';
      for (const l of layers) {
        const c = l[y]?.[x];
        if (c && c !== '.') ch = c;
      }
      row += ch;
    }
    rows.push(row);
  }
  return rows;
}

const urls = new Map<string, string>();
const spriteIds = new WeakMap<Sprite, number>();
let nextId = 0;

/** Colours of the thin outline and halo that keep pieces readable on the Neon board. */
const GLOW = ['rgba(200,240,255,0.85)', 'rgba(62,240,255,0.28)'] as const;

/**
 * A sprite as a small PNG data URL (cached). With `glow`, the sprite is drawn at 3× and
 * given a one-third-pixel light outline plus a soft halo, baked into the image: the same
 * look as stacked drop-shadow filters, which phones re-render far more slowly.
 */
export function spriteUrl(sprite: Sprite, palette: Palette, glow = false): string {
  let id = spriteIds.get(sprite);
  if (id === undefined) spriteIds.set(sprite, (id = nextId++));
  const key = `${id}|${glow ? 1 : 0}|${Object.values(palette).join()}`;
  const hit = urls.get(key);
  if (hit) return hit;
  const { w, h } = spriteSize(sprite);
  const at = (x: number, y: number) => palette[sprite[y]?.[x] ?? '.'] ?? '';
  let url: string;
  if (!glow) {
    const px: string[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.push(at(x, y));
    url = pngDataUrl(w, h, px);
  } else {
    const W = w * 3 + GLOW_PAD * 2;
    const H = h * 3 + GLOW_PAD * 2;
    let px: string[] = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.push(at(Math.floor((x - GLOW_PAD) / 3), Math.floor((y - GLOW_PAD) / 3)));
    for (const colour of GLOW) {
      const src = px;
      const on = (x: number, y: number) => x >= 0 && x < W && y >= 0 && y < H && src[y * W + x] !== '';
      px = src.map((c, i) => {
        if (c) return c;
        const x = i % W;
        const y = (i - x) / W;
        return on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) ? colour : '';
      });
    }
    url = pngDataUrl(W, H, px);
  }
  urls.set(key, url);
  return url;
}
/** Transparent margin (in 1/3 sprite pixels) around a glowing sprite. */
export const GLOW_PAD = 2;

/** One element showing the sprite as a crisp bitmap, centred and scaled to fit. */
export const PixelSprite = memo(function PixelSprite({
  sprite,
  palette,
  size,
  title,
  className,
  glow,
}: {
  sprite: Sprite;
  palette: Palette;
  size?: number | string;
  title?: string;
  className?: string;
  glow?: boolean;
}) {
  const { w, h } = spriteSize(sprite);
  return (
    <span
      className={className ? `px-sprite ${className}` : 'px-sprite'}
      // Without a size the sprite fills the width and its shape sets the height, so it
      // holds its space open wherever it is placed (the chess board relies on this).
      style={{ ...(size === undefined ? { width: '100%', aspectRatio: `${w} / ${h}` } : { width: size, height: size }), backgroundImage: `url(${spriteUrl(sprite, palette, glow)})` }}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    />
  );
});

/** Small deterministic hash → 0..1 (for seeded variation). */
export function seeded(seed: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
