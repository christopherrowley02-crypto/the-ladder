/**
 * Pacing for background analysis. While you're playing, the analysis engine rests three
 * times as long as it works (about a quarter of one CPU core), which keeps the phone
 * cool and the game responsive. Searches are limited by nodes, not time, so the results
 * are identical however long they take.
 */
const REST = 3;
const MAX_REST_MS = 4000;
const SLICE_MS = 200;

export function createPacer(
  busy: () => boolean,
  now: () => number = () => performance.now(),
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): () => Promise<void> {
  let workStarted: number | null = null;
  /** Call before every search. */
  return async () => {
    if (workStarted !== null && busy()) {
      const until = now() + Math.min(MAX_REST_MS, REST * (now() - workStarted));
      while (now() < until && busy()) await sleep(Math.min(SLICE_MS, Math.max(1, until - now())));
    }
    workStarted = now();
  };
}
