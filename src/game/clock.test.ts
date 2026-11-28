import { describe, expect, it } from 'vitest';
import { completeMove, createClock, flaggedAt, formatClock, remainingAt, startTurn } from './clock';

describe('clock', () => {
  it('does not run on each side\'s first move', () => {
    let c = createClock(60, 0);
    c = startTurn(c, 'w', 0, 0);
    expect(remainingAt(c, 'w', 10_000)).toBe(60_000);
    const r = completeMove(c, 10_000);
    expect(r.spentMs).toBe(10_000);
    expect(r.clock.remaining.w).toBe(60_000);
  });

  it('decrements and adds increment from ply 2', () => {
    let c = createClock(180, 2);
    c = startTurn(c, 'w', 1000, 2);
    expect(remainingAt(c, 'w', 6000)).toBe(175_000);
    const r = completeMove(c, 6000);
    expect(r.clock.remaining.w).toBe(177_000);
    expect(r.clockAfterMs).toBe(177_000);
    expect(r.spentMs).toBe(5000);
  });

  it('flags when time runs out', () => {
    let c = createClock(60, 0);
    c = startTurn(c, 'b', 0, 3);
    expect(flaggedAt(c, 59_999)).toBeNull();
    expect(flaggedAt(c, 60_000)).toBe('b');
  });

  it('never flags untimed games', () => {
    let c = createClock(0, 0);
    c = startTurn(c, 'w', 0, 10);
    expect(flaggedAt(c, 1e9)).toBeNull();
    expect(completeMove(c, 5000).clockAfterMs).toBeNull();
  });

  it('formats like Lichess', () => {
    expect(formatClock(300_000)).toBe('5:00');
    expect(formatClock(61_200)).toBe('1:02');
    expect(formatClock(19_950)).toBe('0:19.9');
    expect(formatClock(-5)).toBe('0:00.0');
  });
});
