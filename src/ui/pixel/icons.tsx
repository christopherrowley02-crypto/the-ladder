import { memo } from 'react';
import { spriteRects, type Sprite } from './sprite';

/** 12×12 one-colour pixel icons (drawn in currentColor). */
export const ICONS: Record<string, Sprite> = {
  ladder: ['.XX......XX.', '.XX......XX.', '.XXXXXXXXXX.', '.XX......XX.', '.XX......XX.', '.XXXXXXXXXX.', '.XX......XX.', '.XX......XX.', '.XXXXXXXXXX.', '.XX......XX.', '.XX......XX.', '.XX......XX.'],
  play: ['............', '.....XX.....', '....XXXX....', '....XXXX....', '.....XX.....', '....XXXX....', '.....XX.....', '.....XX.....', '....XXXX....', '...XXXXXX...', '..XXXXXXXX..', '..XXXXXXXX..'],
  you: ['............', '....XXXX....', '...XXXXXX...', '...XXXXXX...', '...XXXXXX...', '....XXXX....', '............', '..XXXXXXXX..', '.XXXXXXXXXX.', '.XXXXXXXXXX.', '.XXXXXXXXXX.', '............'],
  games: ['............', '.XXXXXXXXXX.', '.X........X.', '.X.XXXXXX.X.', '.X........X.', '.X.XXXXXX.X.', '.X........X.', '.X.XXXX...X.', '.X........X.', '.XXXXXXXXXX.', '............', '............'],
  settings: ['.....XX.....', '..XX.XX.XX..', '..XXXXXXXX..', '...XXXXXX...', '.XXXX..XXXX.', '.XXX....XXX.', '.XXX....XXX.', '.XXXX..XXXX.', '...XXXXXX...', '..XXXXXXXX..', '..XX.XX.XX..', '.....XX.....'],
  star: ['.....XX.....', '.....XX.....', '....XXXX....', 'XXXXXXXXXXXX', '.XXXXXXXXXX.', '..XXXXXXXX..', '...XXXXXX...', '...XXXXXX...', '..XXX..XXX..', '..XX....XX..', '.XX......XX.', '............'],
};

const paths = new Map<string, string>();
function iconPath(name: string): string {
  let d = paths.get(name);
  if (d === undefined) {
    d = spriteRects(ICONS[name]!, { X: 'x' })
      .map((r) => `M${r.x} ${r.y}h${r.w}v1h-${r.w}z`)
      .join('');
    paths.set(name, d);
  }
  return d;
}

export const PixelIcon = memo(function PixelIcon({ name, size = 22 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg viewBox="0 0 12 12" width={size} height={size} shapeRendering="crispEdges" className="pixel-icon" aria-hidden>
      <path d={iconPath(name)} fill="currentColor" />
    </svg>
  );
});
