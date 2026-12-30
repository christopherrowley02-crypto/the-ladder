import { memo, useEffect, useRef } from 'react';
import type { PortraitSpec } from './portraitGen';
import { buildScene, drawScene, SH, SW, timeOfDay, type SceneKind, type TimeOfDay } from './sceneGen';

/**
 * Pixel-art backdrop for the ladder:
 *  - "valley": a cosy farm valley with a cabin and a tall wooden ladder; the sky
 *    follows your local time of day (dawn, day, dusk, night with stars and fireflies).
 *  - "city": a rainy neon city at night with a fire-escape ladder.
 *
 * One 160×64 canvas scaled up with crisp pixels, repainted at a low, retro frame rate.
 * It pauses while off-screen or when the app is hidden, and holds still for reduced motion.
 */
const FPS: Record<SceneKind, number> = { valley: 12, city: 20 };

export const PixelScene = memo(function PixelScene({
  kind,
  you,
  opponent,
  time,
  seed = 'ladder',
  duel,
}: {
  kind: SceneKind;
  /** Face-off: you and the opponent either side of a little chess table. */
  duel?: boolean;
  you?: PortraitSpec;
  opponent?: PortraitSpec;
  time?: TimeOfDay;
  seed?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const t = time ?? timeOfDay();
  // Portrait specs may be rebuilt by the parent on every render: compare them by value.
  const key = JSON.stringify([kind, t, seed, !!duel, you, opponent]);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !ctx) return;
    const scene = buildScene({ kind, time: t, seed, you, opponent, duel });
    const img = ctx.createImageData(SW, SH);
    const paint = () => {
      drawScene(scene, performance.now(), img.data);
      ctx.putImageData(img, 0, 0);
    };
    paint();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let onScreen = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    const sync = () => {
      const run = onScreen && document.visibilityState === 'visible';
      if (run && timer === null) timer = setInterval(paint, 1000 / FPS[kind]);
      else if (!run && timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };
    const io = new IntersectionObserver((es) => {
      onScreen = es.at(-1)!.isIntersecting;
      sync();
    });
    io.observe(canvas);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      if (timer !== null) clearInterval(timer);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`pixel-scene scene-${kind} tod-${t}`}>
      <canvas ref={ref} width={SW} height={SH} aria-hidden />
    </div>
  );
});
