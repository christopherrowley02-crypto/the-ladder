import { describe, expect, it } from 'vitest';
import { focusPoints } from './focus';
import type { GameAnalysis } from './analyzeGame';
import type { PatternId } from './patterns';

const ga = (patterns: PatternId[], extra: Partial<GameAnalysis> = {}): GameAnalysis =>
  ({
    userColor: 'w',
    patterns: patterns.map((id) => ({ id, ply: 10, color: 'w', detail: `detail ${id}.` })),
    moves: [],
    time: null,
    quality: { w: null, b: null },
    ...extra,
  }) as unknown as GameAnalysis;

describe('focusPoints', () => {
  it('calls out a streak across games', () => {
    const f = focusPoints(ga(['allowedFork']), [ga(['allowedFork']), ga(['allowedFork', 'hungPiece']), ga([])]);
    expect(f[0]!.title).toMatch(/^Third game in a row: walked into a fork/);
    expect(f[0]!.body).toMatch(/knights/);
  });
  it('ranks the recurring pattern above a one-off', () => {
    const f = focusPoints(ga(['hungPiece', 'missedMate']), [ga(['missedMate']), ga([])]);
    expect(f[0]!.title).toMatch(/Second game in a row: missed a mate/);
    expect(f[1]!.title).toBe('Hung a piece');
  });
  it('praises when nothing went wrong', () => {
    const f = focusPoints(ga([]), []);
    expect(f).toHaveLength(1);
    expect(f[0]!.kind).toBe('positive');
  });
  it('ignores positive patterns as problems', () => {
    const f = focusPoints(ga(['savedLost']), []);
    expect(f[0]!.kind).toBe('positive');
  });
});
