import { sideQuality, type PlyQuality, type SideQuality } from '../../src/analysis/quality';

/** Expand calibration's compact per-ply records into PlyQuality. */
export function pliesToQuality(plies: Array<[number, number, number]>): PlyQuality[] {
  return plies.map(([wb, wa], i) => ({ ply: i, color: i % 2 === 0 ? 'w' : 'b', winBefore: wb, winAfter: wa, loss: Math.max(0, wb - wa) }));
}

export function sidesOf(plies: Array<[number, number, number]>): { w: SideQuality | null; b: SideQuality | null } {
  const q = pliesToQuality(plies);
  return { w: sideQuality(q, 'w'), b: sideQuality(q, 'b') };
}
