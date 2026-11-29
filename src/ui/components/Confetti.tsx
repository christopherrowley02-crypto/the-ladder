import { useMemo } from 'react';

const COLORS = ['#ff6b6b', '#f2c14e', '#5fd08a', '#7cc4ff', '#c38bff', '#ff9f6b'];

/** A small burst of pixel confetti (CSS only; hidden for reduced motion). */
export function Confetti({ count = 26 }: { count?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: `${(i * 37) % 100}%`,
        delay: `${((i * 53) % 40) / 100}s`,
        dur: `${0.9 + ((i * 29) % 50) / 100}s`,
        drift: `${((i * 71) % 60) - 30}px`,
        color: COLORS[i % COLORS.length]!,
        size: i % 3 === 0 ? 8 : 6,
      })),
    [count],
  );
  return (
    <div className="confetti" aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          style={{ left: b.left, animationDelay: b.delay, animationDuration: b.dur, background: b.color, width: b.size, height: b.size, ['--drift' as string]: b.drift }}
        />
      ))}
    </div>
  );
}
