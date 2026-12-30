/**
 * Minimal PNG encoder for pixel art (8-bit palette, stored deflate). A sprite that was
 * hundreds of SVG shapes becomes one small image the browser can cache and draw for
 * almost nothing. Pure code: no canvas needed, so it also runs in tests.
 */
export type RGBA = [number, number, number, number];

const rgbaCache = new Map<string, RGBA>();
/** Parse #rrggbb or rgb()/rgba() (alpha returned as 0–255). */
export function parseColor(c: string): RGBA {
  const hit = rgbaCache.get(c);
  if (hit) return hit;
  let out: RGBA;
  if (c.startsWith('#')) out = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 255];
  else {
    const n = c.slice(c.indexOf('(') + 1, c.indexOf(')')).split(',').map(Number);
    out = [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, Math.round((n[3] ?? 1) * 255)];
  }
  rgbaCache.set(c, out);
  return out;
}

let crcTable: Uint32Array | null = null;
function crc32(b: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const x of b) c = crcTable[(c ^ x) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: number[]): number[] {
  const body = [...type].map((ch) => ch.charCodeAt(0)).concat(data);
  const crc = crc32(Uint8Array.from(body));
  const u32 = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  return [...u32(data.length), ...body, ...u32(crc)];
}

/** Encode w×h pixels ('' = transparent, else a CSS colour) as PNG bytes. At most 255 colours. */
export function encodePng(w: number, h: number, pixels: ArrayLike<string>): Uint8Array {
  const index = new Map<string, number>([['', 0]]);
  const palette: RGBA[] = [[0, 0, 0, 0]];
  const raw: number[] = [];
  for (let y = 0; y < h; y++) {
    raw.push(0); // filter: none
    for (let x = 0; x < w; x++) {
      const c = pixels[y * w + x] ?? '';
      let i = index.get(c);
      if (i === undefined) {
        i = palette.length;
        if (i > 255) throw new Error('too many colours for a palette PNG');
        index.set(c, i);
        palette.push(parseColor(c));
      }
      raw.push(i);
    }
  }
  if (raw.length > 65535) throw new Error('image too large');
  let a = 1;
  let b = 0;
  for (const v of raw) {
    a = (a + v) % 65521;
    b = (b + a) % 65521;
  }
  const len = raw.length;
  const zlib = [0x78, 0x01, 1, len & 255, len >> 8, ~len & 255, (~len >> 8) & 255, ...raw, b >> 8, b & 255, a >> 8, a & 255];
  const dim = (v: number) => [0, 0, v >> 8, v & 255];
  return Uint8Array.from([
    ...[137, 80, 78, 71, 13, 10, 26, 10],
    ...chunk('IHDR', [...dim(w), ...dim(h), 8, 3, 0, 0, 0]),
    ...chunk('PLTE', palette.flatMap((p) => p.slice(0, 3))),
    ...chunk('tRNS', palette.map((p) => p[3])),
    ...chunk('IDAT', zlib),
    ...chunk('IEND', []),
  ]);
}

export function pngDataUrl(w: number, h: number, pixels: ArrayLike<string>): string {
  let s = '';
  for (const b of encodePng(w, h, pixels)) s += String.fromCharCode(b);
  return `data:image/png;base64,${btoa(s)}`;
}
