import type { PieceRenderObject } from 'react-chessboard';
import { PixelSprite } from './sprite';
import { NEUTRAL_DARK, NEUTRAL_LIGHT, PIECE_SPRITES, piecePalette } from './art';
import type { Avatar } from './avatars';

const cache = new Map<string, PieceRenderObject>();

/**
 * Pixel piece set for react-chessboard. Your side (ownColor) is painted in your
 * avatar's colours; the other side uses a neutral palette so the two always contrast.
 */
export function pixelPieces(avatar: Avatar | null, ownColor: 'w' | 'b'): PieceRenderObject {
  const key = `${avatar?.id ?? 'neutral'}:${ownColor}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out: PieceRenderObject = {};
  for (const c of ['w', 'b'] as const) {
    const mine = avatar && c === ownColor;
    const pal = mine ? piecePalette(avatar.pieceHue, c === 'w' ? 'light' : 'dark', avatar.pieceAccent) : c === 'w' ? NEUTRAL_LIGHT : NEUTRAL_DARK;
    for (const p of ['p', 'n', 'b', 'r', 'q', 'k'] as const) {
      const sprite = PIECE_SPRITES[p];
      out[`${c}${p.toUpperCase()}`] = () => (
        <div style={{ width: '100%', height: '100%', padding: '7%', boxSizing: 'border-box' }}>
          <PixelSprite sprite={sprite} palette={pal} />
        </div>
      );
    }
  }
  cache.set(key, out);
  return out;
}
