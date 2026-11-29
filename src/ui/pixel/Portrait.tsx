import { memo, type CSSProperties } from 'react';
import { PixelSprite, seeded } from './sprite';
import { portraitPalette, portraitSprite, type PortraitSpec } from './art';

/**
 * Pixel portrait in a framed tile. The character blinks now and then (a second,
 * closed-eye frame flashes in; each face has its own rhythm). Bust portraits are
 * anchored to the bottom of the frame so shoulders meet the edge.
 */
export const Portrait = memo(function Portrait({ spec, size = 40, title, ring, still }: { spec: PortraitSpec; size?: number; title?: string; ring?: string; still?: boolean }) {
  const palette = portraitPalette(spec);
  const key = `${spec.hair}${spec.accessory}${spec.skin}${spec.outfit}`;
  const style = {
    width: size,
    height: size,
    borderColor: ring ?? 'var(--line)',
    '--ring': ring ?? 'var(--line)',
    '--blink-delay': `${-(seeded(key, 9) * 6).toFixed(2)}s`,
    '--blink-dur': `${(4.5 + seeded(key, 10) * 3).toFixed(2)}s`,
  } as CSSProperties;
  const inner = size - 4;
  return (
    <span className="portrait" style={style} title={title}>
      <PixelSprite sprite={portraitSprite(spec)} palette={palette} size={inner} {...(title ? { title } : {})} />
      {!still && size >= 28 && <PixelSprite className="blink" sprite={portraitSprite(spec, true)} palette={palette} size={inner} />}
    </span>
  );
});
