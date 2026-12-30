import { memo, useEffect, useRef, type CSSProperties } from 'react';
import { PixelSprite, spriteUrl } from './sprite';
import { portraitPalette, portraitSprite, type PortraitSpec } from './art';
import { addBlinker } from './blink';

/**
 * Pixel portrait in a framed tile. The character blinks now and then (see blink.ts).
 * Bust portraits are anchored to the bottom of the frame so shoulders meet the edge.
 */
export const Portrait = memo(function Portrait({ spec, size = 40, title, ring, still }: { spec: PortraitSpec; size?: number; title?: string; ring?: string; still?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const palette = portraitPalette(spec);
  const open = spriteUrl(portraitSprite(spec), palette);
  const shut = spriteUrl(portraitSprite(spec, true), palette);
  const blinks = !still && size >= 28;
  useEffect(() => {
    const img = ref.current?.querySelector<HTMLElement>('.px-sprite');
    return img && blinks ? addBlinker(img, open, shut) : undefined;
  }, [blinks, open, shut]);
  const frame = ring ?? 'var(--line)';
  return (
    <span ref={ref} className="portrait" style={{ width: size, height: size, borderColor: frame, '--ring': frame } as CSSProperties} title={title}>
      <PixelSprite sprite={portraitSprite(spec)} palette={palette} size={size - 4} {...(title ? { title } : {})} />
    </span>
  );
});
