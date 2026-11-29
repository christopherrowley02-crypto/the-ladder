import { memo } from 'react';
import { PixelSprite } from './sprite';
import { portraitPalette, portraitSprite, type PortraitSpec } from './art';

/** Pixel portrait in a rounded frame. */
export const Portrait = memo(function Portrait({ spec, size = 40, title, ring }: { spec: PortraitSpec; size?: number; title?: string; ring?: string }) {
  return (
    <span className="portrait" style={{ width: size, height: size, borderColor: ring ?? 'var(--line)' }} title={title}>
      <PixelSprite sprite={portraitSprite(spec)} palette={portraitPalette(spec)} size={size - 4} {...(title ? { title } : {})} />
    </span>
  );
});
