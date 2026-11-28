import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { applyGuards, makeCandidates, sample, type BiasContext } from './choose';
import { moveFeatures } from './features';
import { strengthParams } from './params';
import { personality } from './personalities';
import { mulberry32 } from '../core/rng';

function featMap(fen: string) {
  const c = new Chess(fen);
  return new Map(c.moves({ verbose: true }).map((m) => [m.lan, moveFeatures(fen, m, { ply: 30 })]));
}

// White to move: Ra8# is mate in one; other moves are normal.
const MATE_FEN = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';

describe('guards', () => {
  const fm = featMap(MATE_FEN);
  const cands = makeCandidates(
    [
      { uci: 'a1a8', cp: 9990, mate: 1 },
      { uci: 'g1f1', cp: 300 },
      { uci: 'h2h3', cp: 290 },
    ],
    fm,
    'engine',
  );
  it('a strong bot always plays mate in one', () => {
    const p = strengthParams(0.7);
    const rng = mulberry32(1);
    for (let i = 0; i < 200; i++) expect(applyGuards(cands, p, rng).forced?.uci).toBe('a1a8');
  });
  it('a beginner sometimes misses it — and then does not stumble into it', () => {
    const p = strengthParams(0);
    const rng = mulberry32(2);
    let missed = 0;
    for (let i = 0; i < 400; i++) {
      const g = applyGuards(cands, p, rng);
      if (!g.forced) {
        missed++;
        expect(g.pool.some((c) => c.uci === 'a1a8')).toBe(false);
      }
    }
    expect(missed / 400).toBeGreaterThan(0.25);
    expect(missed / 400).toBeLessThan(0.6);
  });
  it('a strong bot never allows mate in one when it has alternatives', () => {
    const fen = '6k1/8/8/8/8/8/5PPP/6K1 w - - 0 1';
    const fm2 = featMap(fen);
    const c2 = makeCandidates(
      [
        { uci: 'h2h3', cp: 0 },
        { uci: 'g1f1', cp: -9990, mate: -1 },
      ],
      fm2,
      'engine',
    );
    const rng = mulberry32(3);
    for (let i = 0; i < 100; i++) expect(applyGuards(c2, strengthParams(0.8), rng).pool.map((c) => c.uci)).toEqual(['h2h3']);
  });
});

describe('sample', () => {
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  const fm = featMap(fen);
  const lines = [
    { uci: 'f1b5', cp: 40 },
    { uci: 'd2d4', cp: 35 },
    { uci: 'f1c4', cp: 30 },
    { uci: 'b1c3', cp: 15 },
    { uci: 'a2a3', cp: -30 },
  ];
  const cands = makeCandidates(lines, fm, 'engine');
  const ctx = (skill: number): BiasContext => ({ personality: personality('balanced'), params: strengthParams(skill), evalCp: 40, phase: 'opening' });
  const topShare = (skill: number) => {
    const rng = mulberry32(11);
    let top = 0;
    for (let i = 0; i < 2000; i++) if (sample(cands, strengthParams(skill).temperature, ctx(skill), rng).uci === 'f1b5') top++;
    return top / 2000;
  };
  it('strong bots almost always pick the best move, weak ones sample loosely', () => {
    expect(topShare(1)).toBeGreaterThan(0.75);
    expect(topShare(0)).toBeLessThan(0.45);
    expect(topShare(0.5)).toBeGreaterThan(topShare(0));
  });
  it('never prefers a clearly losing move at high skill', () => {
    const rng = mulberry32(12);
    for (let i = 0; i < 500; i++) expect(sample(cands, strengthParams(0.9).temperature, ctx(0.9), rng).uci).not.toBe('a2a3');
  });
});
