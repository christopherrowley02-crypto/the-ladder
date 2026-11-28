/**
 * Chess clock as a pure state machine. Time is injected (`now` in ms) so it can be
 * unit-tested and so the UI can render from any timer source.
 *
 * Rules: Fischer increment added after each completed move. The first move of each
 * side is untimed (Lichess convention): the clock starts running from White's
 * second move. Time spent is still measured for those moves.
 */
export type Color = 'w' | 'b';

export interface ClockState {
  remaining: Record<Color, number>;
  incMs: number;
  /** Side whose clock is running (null when paused / not started / game over). */
  running: Color | null;
  /** Wall-clock ms when the current turn began (for both timed and untimed turns). */
  turnStartedAt: number | null;
  /** Whether the running side's clock actually decrements this turn. */
  timed: boolean;
  untimedGame: boolean;
}

export function createClock(baseSec: number, incSec: number): ClockState {
  return {
    remaining: { w: baseSec * 1000, b: baseSec * 1000 },
    incMs: incSec * 1000,
    running: null,
    turnStartedAt: null,
    timed: false,
    untimedGame: baseSec === 0,
  };
}

/** Begin `color`'s turn at `now`. `plyIndex` is the index of the move about to be played (0 = White's first). */
export function startTurn(c: ClockState, color: Color, now: number, plyIndex: number): ClockState {
  return { ...c, running: color, turnStartedAt: now, timed: !c.untimedGame && plyIndex >= 2 };
}

/** Remaining time for `color` at `now`, accounting for a running turn. */
export function remainingAt(c: ClockState, color: Color, now: number): number {
  const base = c.remaining[color];
  if (c.running !== color || c.turnStartedAt === null || !c.timed) return base;
  return Math.max(0, base - (now - c.turnStartedAt));
}

/** The side that has run out of time at `now`, if any. */
export function flaggedAt(c: ClockState, now: number): Color | null {
  if (c.untimedGame || !c.running || !c.timed) return null;
  return remainingAt(c, c.running, now) <= 0 ? c.running : null;
}

/** Finish the running side's move at `now`. Returns new state + time spent on the move. */
export function completeMove(c: ClockState, now: number): { clock: ClockState; spentMs: number; clockAfterMs: number | null } {
  if (!c.running || c.turnStartedAt === null) throw new Error('completeMove: no running clock');
  const color = c.running;
  const spentMs = Math.max(0, now - c.turnStartedAt);
  const remaining = { ...c.remaining };
  if (c.timed) remaining[color] = Math.max(0, remaining[color] - spentMs) + c.incMs;
  const clock: ClockState = { ...c, remaining, running: null, turnStartedAt: null, timed: false };
  return { clock, spentMs, clockAfterMs: c.untimedGame ? null : remaining[color] };
}

/** Stop the clock (game over) freezing the current remaining times. */
export function stopClock(c: ClockState, now: number): ClockState {
  if (!c.running) return c;
  const remaining = { ...c.remaining };
  remaining[c.running] = remainingAt(c, c.running, now);
  return { ...c, remaining, running: null, turnStartedAt: null, timed: false };
}

/** Format ms as m:ss, or s.t under 20 s (as on Lichess). */
export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped < 20_000) {
    const s = Math.floor(clamped / 1000);
    const tenths = Math.floor((clamped % 1000) / 100);
    return `0:${String(s).padStart(2, '0')}.${tenths}`;
  }
  const total = Math.ceil(clamped / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
