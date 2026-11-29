import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildMirrorProfile, mirrorErrorMix, mirrorPersonality, mirrorSummary, skillForRating, MIRROR_MIN_GAMES } from './mirror';
import { makeGame } from '../analysis/testUtil';
import type { GameAnalysis, MoveAnalysis } from '../analysis/analyzeGame';
import type { GameRecord } from '../game/types';
import { createNodeEngine } from '../engine/nodeTransport';
import type { EngineClient } from '../engine/EngineClient';
import { decideMove } from './decide';
import { mirrorBookMove } from './mirror';
import { mulberry32 } from '../core/rng';
import { Chess } from 'chess.js';

function fakeAnalysis(g: GameRecord, opts: { checkEvery?: number; endgameAcc?: number }): GameAnalysis {
  const moves = g.moves.map((m, i) => {
    const mine = m.color === g.userColor;
    const phase = i < 10 ? 'opening' : i < 30 ? 'middlegame' : 'endgame';
    const acc = mine && phase === 'endgame' ? (opts.endgameAcc ?? 90) : 90;
    return {
      ply: i,
      color: m.color,
      san: m.san,
      uci: m.uci,
      flags: mine && opts.checkEvery && i % opts.checkEvery === 0 ? '+' : '',
      accuracy: acc,
      loss: acc < 80 ? 12 : 1,
      winBefore: 50,
      winAfter: 50,
      phase,
      timeSpentMs: 3000,
      cls: 'good',
    } as unknown as MoveAnalysis;
  });
  return { userColor: g.userColor, moves, patterns: [], opening: null } as unknown as GameAnalysis;
}

const LONG = 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5 Qb3 Nce7 O-O O-O Rfe1 c6 a4 Qb6 Qxb6 axb6 Ne4 Bf5 Ng3 Bg6 Bxd5 Nxd5 Ne5 Rfd8 Nxg6 hxg6 Re4 Kf8';

describe('mirror profile', () => {
  const games = Array.from({ length: 6 }, (_, i) => ({ ...makeGame(LONG, 'w', '1-0'), id: i + 1 }));
  const analyses = new Map(games.map((g) => [g.id!, fakeAnalysis(g, { checkEvery: 4, endgameAcc: 60 })]));
  const p = buildMirrorProfile(games, analyses);

  it('learns your opening lines', () => {
    expect(p.firstMoves.w[0]).toEqual(['e4', 6]);
    const start = new Chess().fen();
    expect(mirrorBookMove(p, start, 'w', 0, mulberry32(1))).toBe('e2e4');
  });
  it('turns frequent checks into a bias toward checks', () => {
    expect(p.rates.check).toBeGreaterThan(0.2);
    const pers = mirrorPersonality(p);
    const f = { check: true } as never;
    expect(pers.bias(f, { evalCp: 0, phase: 'middlegame' })).toBeGreaterThan(1);
  });
  it('makes more errors in your weak phase', () => {
    expect(p.phaseGap.endgame!).toBeLessThan(-5);
    expect(mirrorPersonality(p).phaseErr.endgame!).toBeGreaterThan(1.5);
  });
  it('mirrors your mistake mix', () => {
    const mix = mirrorErrorMix(p);
    expect(mix.blunder + mix.missTactic + mix.drift).toBeCloseTo(1, 6);
    expect(mix.missTactic).toBeGreaterThan(mix.blunder); // 12-point losses are "mistakes", not blunders
  });
  it('summarises in plain English', () => {
    expect(mirrorSummary(p).join(' ')).toMatch(/e4/);
    expect(MIRROR_MIN_GAMES).toBe(5);
  });
});

describe('skillForRating', () => {
  it('is monotone and spans the calibrated ladder', () => {
    let prev = -1;
    for (let r = 800; r <= 2700; r += 50) {
      const s = skillForRating(r);
      expect(s).toBeGreaterThanOrEqual(prev);
      prev = s;
    }
    expect(skillForRating(1100)).toBeLessThan(skillForRating(2200));
  });
});

describe('mirror bot (real engine)', () => {
  let eng: EngineClient;
  beforeAll(async () => {
    eng = await createNodeEngine();
  });
  afterAll(() => eng.terminate());
  it('plays your own opening moves', async () => {
    const games = Array.from({ length: 5 }, (_, i) => ({ ...makeGame('d4 d5 c4 e6 Nc3 Nf6', 'w', '1-0'), id: i + 1 }));
    const p = buildMirrorProfile(games, new Map());
    const brain = { personality: 'balanced' as const, skill: 0.3, custom: { personality: mirrorPersonality(p), book: (fen: string, c: 'w' | 'b', ply: number, rng: ReturnType<typeof mulberry32>) => mirrorBookMove(p, fen, c, ply, rng) } };
    const d = await decideMove(eng, brain, { startFen: new Chess().fen(), moves: [], clockMs: null, baseMs: 0 }, mulberry32(3));
    expect(d.uci).toBe('d2d4');
    expect(d.reason).toBe('book');
  });
});
