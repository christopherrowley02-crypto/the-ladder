import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNodeEngine } from './nodeTransport';
import { EngineAbortError, type EngineClient } from './EngineClient';

// Integration test against the real WASM engine (same build as the browser uses).
describe('EngineClient (real Stockfish)', () => {
  let eng: EngineClient;
  beforeAll(async () => {
    eng = await createNodeEngine();
  });
  afterAll(() => eng.terminate());

  it('finds mate in one', async () => {
    // White: Kg1, Ra1... Black king h8 boxed by own pawns: Ra8# is mate.
    const r = await eng.search({ fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', depth: 8 });
    expect(r.bestmove).toBe('a1a8');
    expect(r.lines[0]?.score).toEqual({ type: 'mate', value: 1 });
  });

  it('returns MultiPV lines sorted best-first', async () => {
    const r = await eng.search({ fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', nodes: 20000, multipv: 5 });
    expect(r.lines).toHaveLength(5);
    expect(r.lines.map((l) => l.multipv)).toEqual([1, 2, 3, 4, 5]);
    expect(r.lines[0]?.pv[0]).toBe(r.bestmove);
  });

  it('respects searchmoves', async () => {
    const r = await eng.search({ fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', nodes: 5000, searchmoves: ['a2a3'] });
    expect(r.bestmove).toBe('a2a3');
  });

  it('cancels queued and running searches', async () => {
    const p1 = eng.search({ fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', depth: 30 });
    const p2 = eng.search({ fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', depth: 5 });
    const checks = Promise.all([
      expect(p1).rejects.toBeInstanceOf(EngineAbortError),
      expect(p2).rejects.toBeInstanceOf(EngineAbortError),
    ]);
    await new Promise((r) => setTimeout(r, 50));
    eng.cancelAll();
    await checks;
    // Engine still usable afterwards.
    const r = await eng.search({ fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', depth: 6 });
    expect(r.bestmove).toBe('a1a8');
  });
});
