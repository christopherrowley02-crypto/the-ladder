import { useSyncExternalStore } from 'react';
import type { GameSession } from '../game/GameSession';

/**
 * The game in progress lives outside React so switching tabs doesn't end it
 * (clocks keep running, like a real online game).
 */
let active: GameSession | null = null;
const subs = new Set<() => void>();

export function setActiveSession(s: GameSession | null): void {
  active = s;
  // Debug/automation handle (used by the headless browser checks).
  (globalThis as { __ladderSession?: GameSession | null }).__ladderSession = s;
  for (const f of subs) f();
}

export function getActiveSession(): GameSession | null {
  return active;
}

export function useActiveSession(): GameSession | null {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => active,
  );
}

export function useSessionVersion(s: GameSession | null): number {
  return useSyncExternalStore(
    (cb) => (s ? s.subscribe(cb) : () => {}),
    () => (s ? s.version : 0),
  );
}
