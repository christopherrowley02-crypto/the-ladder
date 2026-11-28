import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNodeEngine } from '../engine/nodeTransport';
import type { EngineClient } from '../engine/EngineClient';
import { decideMove } from './decide';
import { mulberry32 } from '../core/rng';

// Integration tests against the real engine.
describe('decideMove (real engine)', () => {
  let eng: EngineClient;
  beforeAll(async () => {
    eng = await createNodeEngine();
  });
  afterAll(() => eng.terminate());

  const run = async (fen: string, skill: number, n: number, seed: number, personality: 'balanced' | 'greedy' = 'balanced') => {
    const rng = mulberry32(seed);
    const out: string[] = [];
    for (let i = 0; i < n; i++) out.push((await decideMove(eng, { personality, skill }, { startFen: fen, moves: [], clockMs: null, baseMs: 0 }, rng)).uci);
    return out;
  };

  it('an 1800+ bot always finds mate in one', async () => {
    const moves = await run('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 0.7, 25, 1);
    expect(new Set(moves)).toEqual(new Set(['a1a8']));
  });

  it('an 1800+ bot always takes a hanging queen', async () => {
    // Black queen on d4 hangs to the knight on f3 (nothing defends it).
    const moves = await run('r1b1kbnr/pppp1ppp/2n5/4p3/3qP3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 0 5', 0.75, 20, 2);
    expect(moves.every((m) => m === 'f3d4')).toBe(true);
  });

  it('a 400-level bot makes real mistakes over many decisions', async () => {
    // Quiet middlegame: count moves that are not among a strong bot's choices.
    const fen = 'r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 10';
    const weak = await run(fen, 0, 40, 3);
    const strong = await run(fen, 1, 20, 4);
    expect(new Set(weak).size).toBeGreaterThan(new Set(strong).size);
  });
});
