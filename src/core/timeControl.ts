/** Time controls offered before each game (spec §1). */
export type TcCategory = 'bullet' | 'blitz' | 'rapid' | 'untimed';

export interface TimeControl {
  id: string;
  /** Initial time in seconds (0 = untimed). */
  base: number;
  /** Increment per move in seconds. */
  inc: number;
  category: TcCategory;
  label: string;
}

const tc = (base: number, inc: number, category: TcCategory): TimeControl => ({
  id: category === 'untimed' ? 'untimed' : `${base / 60}+${inc}`,
  base,
  inc,
  category,
  label: category === 'untimed' ? 'Untimed' : `${base / 60}+${inc}`,
});

export const TIME_CONTROLS: readonly TimeControl[] = [
  tc(60, 0, 'bullet'),
  tc(120, 1, 'bullet'),
  tc(180, 0, 'blitz'),
  tc(180, 2, 'blitz'),
  tc(300, 0, 'blitz'),
  tc(300, 3, 'blitz'),
  tc(600, 0, 'rapid'),
  tc(600, 5, 'rapid'),
  tc(900, 10, 'rapid'),
  tc(0, 0, 'untimed'),
];

export function getTimeControl(id: string): TimeControl {
  const found = TIME_CONTROLS.find((t) => t.id === id);
  if (!found) throw new Error(`Unknown time control ${id}`);
  return found;
}

/** Rated categories: untimed games never count toward rating or time stats. */
export const RATED_CATEGORIES = ['bullet', 'blitz', 'rapid'] as const;
export type RatedCategory = (typeof RATED_CATEGORIES)[number];

export function isRated(tcv: TimeControl): tcv is TimeControl & { category: RatedCategory } {
  return tcv.category !== 'untimed';
}

/** Lichess-style estimated game duration (base + 40 × inc), used for categorising. */
export function estimatedSeconds(tcv: TimeControl): number {
  return tcv.base + 40 * tcv.inc;
}
