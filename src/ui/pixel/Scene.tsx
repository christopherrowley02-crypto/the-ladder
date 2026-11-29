import { memo, useMemo, type ReactNode } from 'react';
import { seeded, spriteRects, type Palette, type Sprite } from './sprite';
import { walkerPalette, walkerSprite } from './walker';
import type { PortraitSpec } from './portraitGen';
import { mix } from './color';

/**
 * Pixel-art backdrops for the ladder, drawn procedurally into a 160×64 buffer:
 *  - "valley": a cosy farm valley with a cabin and a tall wooden ladder; the sky
 *    follows your local time of day (dawn, day, dusk, night with stars and fireflies).
 *  - "city": a rainy neon city at night with a fire-escape ladder.
 * Moving parts (clouds, rain, twinkles, smoke, characters) are separate layers
 * animated with CSS, and stop for reduced motion.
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

type Run = { x: number; y: number; w: number; fill: string };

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
  runs(): Run[] {
    const out: Run[] = [];
    for (let y = 0; y < SH; y++) {
      let x = 0;
      while (x < SW) {
        const c = this.px[y * SW + x]!;
        if (!c) {
          x++;
          continue;
        }
        let w = 1;
        while (x + w < SW && this.px[y * SW + x + w] === c) w++;
        out.push({ x, y, w, fill: c });
        x += w;
      }
    }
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
function valley(t: TimeOfDay, seed: string): Run[] {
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
  return b.runs();
}

const CITY_WINDOWS = ['#3ef0ff', '#ff3ea5', '#ffcf5a', '#b28cff'];

function city(seed: string): Run[] {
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
  return b.runs();
}

/* ------------------------------------------------------------------ dynamic bits */

function cloudRuns(seed: string, fill: string, shade: string): Run[] {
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
  return b.runs();
}

function starRuns(seed: string): { steady: Run[]; twinkle: Run[] } {
  const steady: Run[] = [];
  const twinkle: Run[] = [];
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(seeded(seed, 500 + i) * SW);
    const y = Math.floor(seeded(seed, 600 + i) * 22);
    if (x > 96 && x < 116 && y < 20) continue; // keep the moon clear
    (i % 4 === 0 ? twinkle : steady).push({ x, y, w: 1, fill: i % 7 === 0 ? '#fff3b0' : '#e8ecff' });
  }
  return { steady, twinkle };
}

function rainRuns(seed: string): Run[] {
  // Periodic in y (period SH) so a translate of SH loops seamlessly.
  const out: Run[] = [];
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(seeded(seed, 700 + i) * (SW + 10));
    const y = Math.floor(seeded(seed, 800 + i) * SH);
    for (const off of [0, -SH]) for (let k = 0; k < 3; k++) out.push({ x: x - k, y: y + off + k, w: 1, fill: 'rgba(170,200,255,0.4)' });
  }
  return out;
}

const Rects = ({ runs }: { runs: Run[] }) => (
  <>
    {runs.map((r, i) => (
      <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
    ))}
  </>
);

function SpriteG({ sprite, palette, x, y }: { sprite: Sprite; palette: Palette; x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {spriteRects(sprite, palette).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </g>
  );
}

/** A character with a two-frame walk cycle (frames swap via CSS). */
function Walker({ spec, x, y, walking, className }: { spec: PortraitSpec; x: number; y: number; walking?: boolean; className?: string }) {
  const pal = walkerPalette(spec);
  return (
    <g className={className} transform={`translate(${x} ${y})`}>
      <g className="walker-body">
        <g className={walking ? 'frame-a' : undefined}>
          <SpriteG sprite={walkerSprite(spec, 0)} palette={pal} x={0} y={0} />
        </g>
        {walking && (
          <g className="frame-b">
            <SpriteG sprite={walkerSprite(spec, 1)} palette={pal} x={0} y={0} />
          </g>
        )}
      </g>
    </g>
  );
}

/** A small table with a chessboard on it (for face-offs). */
function ChessTable({ x, y }: { x: number; y: number }) {
  const cells: ReactNode[] = [];
  for (let i = 0; i < 8; i++) cells.push(<rect key={i} x={x + 2 + i * 2} y={y - 1} width={2} height={1} fill={i % 2 ? '#4a2c17' : '#f3e2b8'} />);
  return (
    <g>
      <rect x={x} y={y} width={20} height={2} fill="#8a5530" />
      <rect x={x} y={y + 2} width={20} height={1} fill="#5a3219" />
      <rect x={x + 2} y={y + 3} width={2} height={5} fill="#5a3219" />
      <rect x={x + 16} y={y + 3} width={2} height={5} fill="#5a3219" />
      {cells}
      <rect x={x + 5} y={y - 4} width={1} height={3} fill="#f3e2b8" />
      <rect x={x + 14} y={y - 4} width={1} height={3} fill="#2a1d1f" />
    </g>
  );
}

export const PixelScene = memo(function PixelScene({
  kind,
  you,
  opponent,
  time,
  seed = 'ladder',
  duel,
  children,
}: {
  kind: SceneKind;
  /** Face-off: you and the opponent either side of a little chess table. */
  duel?: boolean;
  you?: PortraitSpec;
  opponent?: PortraitSpec;
  time?: TimeOfDay;
  seed?: string;
  children?: ReactNode;
}) {
  const t = time ?? timeOfDay();
  const base = useMemo(() => (kind === 'city' ? city(seed) : valley(t, seed)), [kind, t, seed]);
  const clouds = useMemo(() => (kind === 'valley' && t !== 'night' ? cloudRuns(seed, VALLEY[t].cloud, VALLEY[t].cloudShade) : []), [kind, t, seed]);
  const stars = useMemo(() => (kind === 'city' || t === 'night' || t === 'dawn' ? starRuns(seed) : null), [kind, t, seed]);
  const rain = useMemo(() => (kind === 'city' ? rainRuns(seed) : []), [kind, seed]);
  const fireflies = kind === 'valley' && (t === 'night' || t === 'dusk');
  return (
    <div className={`pixel-scene scene-${kind} tod-${t}`}>
      <svg viewBox={`0 0 ${SW} ${SH}`} preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" aria-hidden>
        <Rects runs={base} />
        {stars && (
          <g className={kind === 'city' ? 'stars dim' : 'stars'}>
            <Rects runs={stars.steady} />
            <g className="twinkle">
              <Rects runs={stars.twinkle} />
            </g>
          </g>
        )}
        {clouds.length > 0 && (
          <g className="clouds">
            <Rects runs={clouds} />
            <g transform={`translate(${-SW} 0)`}>
              <Rects runs={clouds} />
            </g>
          </g>
        )}
        {kind === 'valley' && (
          <g className="smoke">
            {[0, 1, 2].map((k) => (
              <rect key={k} className={`puff p${k}`} x={27} y={27} width={2} height={2} fill={t === 'night' ? '#4a5070' : '#e8e8ee'} />
            ))}
          </g>
        )}
        {kind === 'city' && (
          <g className="neon">
            <rect className="sign s1" x={70} y={30} width={10} height={2} fill="#ff3ea5" />
            <rect className="sign s2" x={96} y={24} width={2} height={9} fill="#3ef0ff" />
            <rect className="sign s3" x={104} y={38} width={8} height={2} fill="#ffcf5a" />
            <rect className="beacon" x={60} y={35} width={1} height={1} fill="#ff4d4d" />
          </g>
        )}
        {duel ? (
          <>
            <ChessTable x={72} y={kind === 'city' ? 47 : 52} />
            {you && <Walker spec={you} x={56} y={kind === 'city' ? 36 : 41} className="climber" />}
            {opponent && <Walker spec={opponent} x={94} y={kind === 'city' ? 36 : 41} className="climber late" />}
          </>
        ) : (
          <>
            {opponent && <Walker spec={opponent} x={128 - 1} y={kind === 'city' ? 14 : 16} className="climber" />}
            {you && <Walker spec={you} x={kind === 'city' ? 70 : 76} y={kind === 'city' ? 36 : 41} walking className="pacer" />}
          </>
        )}
        {fireflies && (
          <g className="fireflies">
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <rect key={k} className={`fly f${k}`} x={40 + k * 15} y={47 + (k % 3) * 3} width={1} height={1} fill="#fff27a" />
            ))}
          </g>
        )}
        {rain.length > 0 && (
          <g className="rain">
            <Rects runs={rain} />
          </g>
        )}
        {children}
      </svg>
    </div>
  );
});
