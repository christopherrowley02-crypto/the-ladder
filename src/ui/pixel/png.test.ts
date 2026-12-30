import { describe, expect, it } from 'vitest';
import { inflateSync } from 'node:zlib';
import { encodePng, parseColor } from './png';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PixelSprite, spriteUrl } from './sprite';
import { PIECE_SPRITES, NEUTRAL_DARK, boardPattern } from './art';

/** Decode our PNGs with a real inflate: returns size and RGBA per pixel. */
function decode(b: Uint8Array) {
  const v = Buffer.from(b);
  expect([...v.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks: Record<string, Buffer> = {};
  for (let i = 8; i < v.length; ) {
    const n = v.readUInt32BE(i);
    chunks[v.toString('latin1', i + 4, i + 8)] = v.subarray(i + 8, i + 8 + n);
    i += 12 + n;
  }
  const w = chunks.IHDR!.readUInt32BE(0);
  const h = chunks.IHDR!.readUInt32BE(4);
  const raw = inflateSync(chunks.IDAT!); // also verifies the checksum
  const at = (x: number, y: number) => {
    const i = raw[y * (w + 1) + 1 + x]!;
    return [...chunks.PLTE!.subarray(i * 3, i * 3 + 3), chunks.tRNS![i]!];
  };
  return { w, h, at };
}
const fromUrl = (u: string) => decode(Buffer.from(u.slice(u.indexOf(',') + 1).replace(/\)$/, ''), 'base64'));

describe('png encoder', () => {
  it('round-trips colours and transparency', () => {
    const p = decode(encodePng(3, 2, ['#ff0000', '', '#00ff80', 'rgba(1,2,3,0.5)', '#ff0000', '']));
    expect([p.w, p.h]).toEqual([3, 2]);
    expect(p.at(0, 0)).toEqual([255, 0, 0, 255]);
    expect(p.at(1, 0)[3]).toBe(0);
    expect(p.at(2, 0)).toEqual([0, 255, 128, 255]);
    expect(p.at(0, 1)).toEqual([1, 2, 3, 128]);
  });

  it('draws a sprite pixel for pixel, and caches it', () => {
    const url = spriteUrl(PIECE_SPRITES.q, NEUTRAL_DARK);
    expect(spriteUrl(PIECE_SPRITES.q, { ...NEUTRAL_DARK })).toBe(url);
    const p = fromUrl(url);
    PIECE_SPRITES.q.forEach((row, y) => [...row].forEach((ch, x) => (ch === '.' ? expect(p.at(x, y)[3]).toBe(0) : expect(p.at(x, y)).toEqual(parseColor(NEUTRAL_DARK[ch]!)))));
  });

  it('bakes a glow around the piece without touching the piece', () => {
    const p = fromUrl(spriteUrl(PIECE_SPRITES.q, NEUTRAL_DARK, true));
    expect([p.w, p.h]).toEqual([43, 43]);
    PIECE_SPRITES.q.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && expect(p.at(x * 3 + 3, y * 3 + 3)).toEqual(parseColor(NEUTRAL_DARK[ch]!))));
  });

  it('holds its space open without a fixed size, so board squares keep their height', () => {
    const html = renderToStaticMarkup(createElement(PixelSprite, { sprite: PIECE_SPRITES.q, palette: NEUTRAL_DARK }));
    expect(html).toContain('width:100%;aspect-ratio:13 / 13');
  });

  it('keeps board textures small', () => {
    expect(boardPattern('planks', 'farm')!.length).toBeLessThan(1000);
    expect(boardPattern('none')).toBeUndefined();
  });
});
