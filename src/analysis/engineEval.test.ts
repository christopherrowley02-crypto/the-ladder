import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { createNodeEngine } from '../engine/nodeTransport';
import type { EngineClient } from '../engine/EngineClient';
import { evaluateGame, moveEvals, whiteWinPercents } from './engineEval';
import { sideQuality, errorKind } from './quality';
import { computePhases } from './phases';

function ucis(sans: string[]): string[] {
  const c = new Chess();
  return sans.map((s) => c.move(s).lan);
}

describe('evaluateGame (real engine)', () => {
  let eng: EngineClient;
  beforeAll(async () => {
    eng = await createNodeEngine();
  });
  afterAll(() => eng.terminate());

  it('flags a hung queen as a blunder and a mate as terminal', async () => {
    // 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6?? 4.Qxf7#
    const moves = ucis(['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#']);
    const start = new Chess().fen();
    const evals = await evaluateGame(eng, start, moves, { nodes: 30_000, multipv: 2 });
    expect(evals).toHaveLength(8);
    expect(evals[7]!.terminal).toBe('checkmate');
    const me = moveEvals(evals, moves, 'w');
    const nf6 = me[5]!;
    expect(nf6.color).toBe('b');
    expect(nf6.loss).toBeGreaterThan(40);
    expect(errorKind(nf6)).toBe('blunder');
    expect(me[6]!.isBest).toBe(true);
    const ww = whiteWinPercents(evals, start);
    expect(ww[7]).toBeGreaterThan(97);
    const q = sideQuality(me, 'b', computePhases(evals.map(() => start)))!;
    expect(q.blunderRate).toBeGreaterThan(0.3);
  });
});
