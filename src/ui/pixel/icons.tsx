import { PixelSprite, type Sprite } from './sprite';

/** 12×12 one-colour pixel icons (drawn in currentColor). */
export const ICONS: Record<string, Sprite> = {
  ladder: ['.XX......XX.', '.XX......XX.', '.XXXXXXXXXX.', '.XX......XX.', '.XX......XX.', '.XXXXXXXXXX.', '.XX......XX.', '.XX......XX.', '.XXXXXXXXXX.', '.XX......XX.', '.XX......XX.', '.XX......XX.'],
  play: ['............', '.....XX.....', '....XXXX....', '....XXXX....', '.....XX.....', '....XXXX....', '.....XX.....', '.....XX.....', '....XXXX....', '...XXXXXX...', '..XXXXXXXX..', '..XXXXXXXX..'],
  you: ['............', '....XXXX....', '...XXXXXX...', '...XXXXXX...', '...XXXXXX...', '....XXXX....', '............', '..XXXXXXXX..', '.XXXXXXXXXX.', '.XXXXXXXXXX.', '.XXXXXXXXXX.', '............'],
  games: ['............', '.XXXXXXXXXX.', '.X........X.', '.X.XXXXXX.X.', '.X........X.', '.X.XXXXXX.X.', '.X........X.', '.X.XXXX...X.', '.X........X.', '.XXXXXXXXXX.', '............', '............'],
  settings: ['.....XX.....', '..XX.XX.XX..', '..XXXXXXXX..', '...XXXXXX...', '.XXXX..XXXX.', '.XXX....XXX.', '.XXX....XXX.', '.XXXX..XXXX.', '...XXXXXX...', '..XXXXXXXX..', '..XX.XX.XX..', '.....XX.....'],
  star: ['.....XX.....', '.....XX.....', '....XXXX....', 'XXXXXXXXXXXX', '.XXXXXXXXXX.', '..XXXXXXXX..', '...XXXXXX...', '...XXXXXX...', '..XXX..XXX..', '..XX....XX..', '.XX......XX.', '............'],
};

const PAL = { X: 'currentColor' };

export function PixelIcon({ name, size = 22 }: { name: keyof typeof ICONS; size?: number }) {
  return <PixelSprite sprite={ICONS[name]!} palette={PAL} size={size} className="pixel-icon" />;
}
