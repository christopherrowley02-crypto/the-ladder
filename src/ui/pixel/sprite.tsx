import { memo } from 'react';

/**
 * Tiny pixel-art engine. A sprite is rows of characters; each character is a palette
 * slot ('.' = transparent). Rendering merges horizontal runs into SVG rects with
 * crisp edges, so sprites scale to any size without blurring.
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

export const PixelSprite = memo(function PixelSprite({ sprite, palette, size, title, className }: { sprite: Sprite; palette: Palette; size?: number | string; title?: string; className?: string }) {
  const { w, h } = spriteSize(sprite);
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={size ?? '100%'}
      height={size ?? '100%'}
      shapeRendering="crispEdges"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {spriteRects(sprite, palette).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </svg>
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
