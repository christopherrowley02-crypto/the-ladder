import { Chess } from 'chess.js';

interface OpeningData {
  names: Array<[string, string]>;
  named: Record<string, number>;
  theory: string[];
}

let data: { names: Array<[string, string]>; named: Map<string, number>; theory: Set<string> } | null = null;

/** Lazy-load the bundled Lichess opening dataset (~120 KB gzipped). */
export async function loadOpenings(): Promise<void> {
  if (data) return;
  const mod = (await import('../data/openings.json')) as unknown as { default?: OpeningData } & OpeningData;
  const d = mod.default ?? mod;
  data = { names: d.names, named: new Map(Object.entries(d.named)), theory: new Set(d.theory) };
}

export const epd = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

export interface OpeningInfo {
  eco: string;
  name: string;
  /** Family = name up to the first colon, e.g. "Sicilian Defense". */
  family: string;
  /** Ply index (0-based) of the last move that reached a named position. */
  namedPly: number;
  /** Last ply index whose resulting position is still in theory (-1 = none). */
  lastBookPly: number;
  /** First ply index that left theory (null if the game never left theory). */
  leftTheoryPly: number | null;
  /** Who played the first out-of-book move. */
  leftBy: 'w' | 'b' | null;
}

/**
 * Identify the opening of a game from its UCI moves (standard start only).
 * A position is "in theory" if it appears along any line of the dataset.
 */
export function identifyOpening(uciMoves: string[]): OpeningInfo | null {
  if (!data) throw new Error('call loadOpenings() first');
  const c = new Chess();
  let best: { idx: number; ply: number } | null = null;
  let lastBookPly = -1;
  let left: number | null = null;
  for (let i = 0; i < uciMoves.length && i < 60; i++) {
    const m = uciMoves[i]!;
    try {
      c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    } catch {
      break;
    }
    const key = epd(c.fen());
    const n = data.named.get(key);
    if (n !== undefined) best = { idx: n, ply: i };
    if (data.theory.has(key)) {
      if (left === null) lastBookPly = i;
    } else if (left === null) left = i;
    // Transpositions back into theory after leaving don't extend the book phase.
    if (left !== null && i > left + 12) break;
  }
  if (!best) return left === 0 ? { eco: 'A00', name: 'Uncommon opening', family: 'Uncommon opening', namedPly: -1, lastBookPly: -1, leftTheoryPly: 0, leftBy: 'w' } : null;
  const [eco, name] = data.names[best.idx]!;
  return {
    eco,
    name,
    family: name.split(':')[0]!.trim(),
    namedPly: best.ply,
    lastBookPly,
    leftTheoryPly: left,
    leftBy: left === null ? null : left % 2 === 0 ? 'w' : 'b',
  };
}
