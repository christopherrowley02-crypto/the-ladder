import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNodeEngine } from '../engine/nodeTransport';
import type { EngineClient } from '../engine/EngineClient';
import { analyzeGame } from './analyzeGame';
import { makeGame } from './testUtil';

describe('analyzeGame (real engine)', () => {
  let eng: EngineClient;
  beforeAll(async () => {
    eng = await createNodeEngine({ Hash: 32 });
  });
  afterAll(() => eng.terminate());

  it('analyses the Blackburne Shilling trap', async () => {
    const g = makeGame('e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#', 'w', '0-1');
    const a = await analyzeGame(eng, g, { preset: 'fast' });
    expect(a.moves).toHaveLength(14);
    expect(a.opening?.family).toMatch(/Italian Game/);
    // 5.Nxf7?? (ply 8) is a big error; the game ends in mate.
    const nxf7 = a.moves[8]!;
    expect(nxf7.san).toBe('Nxf7');
    expect(['blunder', 'mistake', 'missedWin']).toContain(nxf7.cls);
    expect(a.critical.length).toBeGreaterThanOrEqual(1);
    expect(a.critical.every((c) => c.why.length > 20)).toBe(true);
    expect(a.story).toMatch(/Italian Game/);
    expect(a.accuracy.w!).toBeLessThan(a.accuracy.b!);
    expect(a.whiteWin.at(-1)!).toBeLessThan(5);
    // Book moves are recognised as such.
    expect(a.moves[0]!.cls).toBe('book');
  });
});
