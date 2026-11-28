import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNodeEngine } from '../../engine/nodeTransport';
import type { EngineClient } from '../../engine/EngineClient';
import { analyzeGame, type MoveAnalysis } from '../analyzeGame';
import { makeGame } from '../testUtil';
import { notConverted, savedLost, boxedOnBackRank } from './detectors';
import type { PatternContext } from './index';
import { Chess } from 'chess.js';
import { forkOf } from './tactics';

/** Pattern detectors, tested on real positions with the real engine (STANDARD analysis). */
describe('pattern detectors (real engine)', () => {
  let eng: EngineClient;
  beforeAll(async () => {
    eng = await createNodeEngine({ Hash: 32 });
  });
  afterAll(() => eng.terminate());

  const run = async (sans: string, user: 'w' | 'b', result: '1-0' | '0-1' | '1/2-1/2' | '*' = '*', fen?: string) => {
    const g = makeGame(sans, user, result, fen);
    const a = await analyzeGame(eng, g, { preset: 'standard' });
    return a.patterns.map((p) => `${p.id}@${p.ply}`);
  };

  it('hung a piece: 3.Qxe5+?? drops the queen', async () => {
    expect(await run('e4 e5 Qh5 Nc6 Qxe5+ Nxe5', 'w')).toContain('hungPiece@4');
  });

  it('hung a piece: 2.Bg5?? drops the bishop to Qxg5', async () => {
    expect(await run('d4 e5 Bg5 Qxg5', 'w')).toContain('hungPiece@2');
  });

  it('missed a free capture: the queen on h4 was free', async () => {
    expect(await run('e4 e5 Nf3 Qh4 d3 Qh5', 'w')).toContain('missedFreeCapture@4');
  });

  it('missed mate: Qxf7# was available', async () => {
    expect(await run('e4 e5 Bc4 Nc6 Qh5 Nf6 d3 g6', 'w')).toContain('missedMate@6');
  });

  it('allowed mate: 3...Nf6?? allows Qxf7#', async () => {
    expect(await run('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#', 'b', '1-0')).toContain('allowedMate@5');
  });

  it("allowed mate: the fool's mate", async () => {
    expect(await run('f3 e5 g4 Qh4#', 'w', '0-1')).toContain('allowedMate@2');
  });

  it('missed fork: Nc7+ wins the rook', async () => {
    expect(await run('Kd2 Kd7', 'w', '*', 'r3k3/pp6/8/1N6/8/8/PP6/4K3 w - - 0 1')).toContain('missedFork@0');
  });

  it('allowed fork: ...Re7?? walks into Nf5+', async () => {
    expect(await run('Re7 Nf5+', 'b', '*', '4r3/5pkp/8/8/3N4/8/5PPP/6K1 b - - 0 1')).toContain('allowedFork@0');
  });

  it('back-rank weakness: Rd7?? allows Re1#', async () => {
    const hits = await run('Rd7 Re1#', 'w', '0-1', '4r1k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    expect(hits).toContain('backRank@0');
    expect(hits).toContain('allowedMate@0');
  });

  it('no false tags in a clean opening', async () => {
    expect(await run('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3', 'w')).toEqual([]);
  });
});

describe('game-level detectors', () => {
  const ctx = (wins: number[], result: '1-0' | '0-1' | '1/2-1/2'): PatternContext => {
    const moves = wins.map((w, i) => ({ ply: i * 2, color: 'w', winAfter: w, winBefore: w }) as unknown as MoveAnalysis);
    return { game: { result, moves: [] } as never, moves, feats: [], evals: [], userColor: 'w' };
  };
  it("didn't convert a winning position", () => {
    expect(notConverted(ctx([50, 70, 88, 91, 60, 40], '1/2-1/2'))).toHaveLength(1);
    expect(notConverted(ctx([50, 88, 91, 99], '1-0'))).toHaveLength(0);
    expect(notConverted(ctx([50, 88, 60, 40], '0-1'))).toHaveLength(0); // a single moment isn't enough
  });
  it('saved a lost position', () => {
    expect(savedLost(ctx([50, 12, 10, 30, 50], '1/2-1/2'))).toHaveLength(1);
    expect(savedLost(ctx([50, 12, 10, 3], '0-1'))).toHaveLength(0);
  });
});

describe('tactics helpers', () => {
  it('forkOf requires a safe forking piece', () => {
    expect(forkOf('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7')?.names).toEqual(['rook on a8', 'king']);
    // Same fork but the c7 square is guarded by a pawn on b8? Use a rook on c8 guarding c7.
    expect(forkOf('r1r1k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7')).toBeNull();
  });
  it('boxedOnBackRank', () => {
    expect(boxedOnBackRank(new Chess('4r1k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1'), 'w')).toBe(true);
    expect(boxedOnBackRank(new Chess('4r1k1/5ppp/8/8/8/7P/5PP1/6K1 w - - 0 1'), 'w')).toBe(false);
  });
});
