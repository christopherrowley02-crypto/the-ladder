import { describe, expect, it } from 'vitest';
import { timeReport } from './timeReport';
import type { MoveRecord } from '../game/types';

function moves(spec: Array<[number, number]>): MoveRecord[] {
  // [spentMs, clockAfterMs] alternating colours starting with White
  return spec.map(([s, c], i) => ({ san: `m${i}`, uci: 'a2a3', color: i % 2 === 0 ? 'w' : 'b', fen: '', timeSpentMs: s, clockAfterMs: c }));
}

describe('timeReport', () => {
  it('detects mistakes clustering under time pressure', () => {
    const spec: Array<[number, number]> = [];
    let clock = 180_000;
    // 40 White moves of 4.4 s each from 3:00: the last three start under 20 s.
    for (let i = 0; i < 80; i++) {
      const spent = i % 2 === 0 ? 4400 : 1000;
      if (i % 2 === 0) clock -= spent;
      spec.push([spent, i % 2 === 0 ? clock : 170_000]);
    }
    const ms = moves(spec);
    const losses = ms.map((m) => (m.color === 'w' && (m.clockAfterMs ?? 0) < 16_000 ? 25 : 0));
    const r = timeReport({ moves: ms, userColor: 'w', baseMs: 180_000, losses, criticality: losses.map(() => 0), phases: ms.map(() => 'middlegame') })!;
    expect(r.lowTime.moves).toBe(3);
    expect(r.lowTime.errors).toBe(3);
    expect(r.normalTime.errors).toBe(0);
    expect(r.notes.join(' ')).toMatch(/low on time/);
  });
  it('flags critical moves played fast and long thinks', () => {
    const spec: Array<[number, number]> = [];
    for (let i = 0; i < 40; i++) spec.push([i === 20 ? 40_000 : i === 30 ? 300 : 4000, 150_000]);
    const ms = moves(spec);
    const losses = ms.map((_, i) => (i === 30 ? 30 : 0));
    const r = timeReport({ moves: ms, userColor: 'w', baseMs: 300_000, losses, criticality: losses.map(() => 0), phases: ms.map(() => 'middlegame') })!;
    expect(r.longThinks[0]!.ply).toBe(20);
    expect(r.rushed.map((x) => x.ply)).toContain(30);
  });
  it('returns null for untimed games', () => {
    expect(timeReport({ moves: moves([[1, 1]]), userColor: 'w', baseMs: 0, losses: [], criticality: [], phases: [] })).toBeNull();
  });
});
