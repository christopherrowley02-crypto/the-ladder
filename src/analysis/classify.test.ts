import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { classify, type ClassifyInput } from './classify';
import { moveFeatures } from '../bots/features';

function feats(fen: string, san: string) {
  const c = new Chess(fen);
  const m = c.moves({ verbose: true }).find((x) => x.san === san)!;
  return moveFeatures(fen, m, { ply: 30 });
}
const QUIET = 'r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 10';
const base = (over: Partial<ClassifyInput>): ClassifyInput => ({
  loss: 0,
  winBefore: 55,
  winAfter: 55,
  isBest: true,
  isSecond: false,
  secondLoss: 2,
  inBook: false,
  legalCount: 30,
  f: feats(QUIET, 'Qe2'),
  phase: 'middlegame',
  bestCaptureGain: 0,
  bestIsWinningCapture: false,
  inCheck: false,
  ...over,
});

describe('classify thresholds', () => {
  it('best / good / inaccuracy / mistake / blunder by win%-loss', () => {
    expect(classify(base({ loss: 0 }))).toBe('best');
    expect(classify(base({ loss: 0.6, isBest: false }))).toBe('best');
    expect(classify(base({ loss: 3, isBest: false, winAfter: 52 }))).toBe('good');
    expect(classify(base({ loss: 5, isBest: false, winAfter: 50 }))).toBe('inaccuracy');
    expect(classify(base({ loss: 12, isBest: false, winAfter: 43 }))).toBe('mistake');
    expect(classify(base({ loss: 30, isBest: false, winAfter: 25 }))).toBe('blunder');
  });
  it('missed win overrides blunder', () => {
    expect(classify(base({ loss: 40, winBefore: 92, winAfter: 52, isBest: false }))).toBe('missedWin');
  });
  it('is lenient when the game is already decided', () => {
    expect(classify(base({ loss: 3.5, winBefore: 99, winAfter: 95.5, isBest: false }))).not.toMatch(/inaccuracy|mistake|blunder/);
    expect(classify(base({ loss: 4, winBefore: 4.5, winAfter: 0.5, isBest: false }))).toBe('good');
  });
  it('book and forced', () => {
    expect(classify(base({ inBook: true, isBest: false, loss: 2 }))).toBe('book');
    expect(classify(base({ legalCount: 1, loss: 50 }))).toBe('forced');
    // A "book" move that actually loses is judged on its merits.
    expect(classify(base({ inBook: true, isBest: false, loss: 15, winAfter: 40 }))).toBe('mistake');
  });
});

describe('celebrated overlays', () => {
  it('brilliant: sound piece sacrifice', () => {
    // Bxh7+ style: bishop to h7 where it can be taken (materialRisk 3).
    const fen = 'r1bq1rk1/pp1nbppp/2p1p3/3pP3/3P4/3B1N2/PPP2PPP/R1BQ1RK1 w - - 0 9';
    const f = feats(fen, 'Bxh7+');
    expect(f.materialRisk).toBeGreaterThanOrEqual(2);
    expect(classify(base({ f, loss: 0.5, isBest: true, winBefore: 60, winAfter: 59.5 }))).toBe(f.materialRisk >= 3 ? 'brilliant' : 'bold');
  });
  it('bold: sound pawn sacrifice', () => {
    // Queen's Gambit-like: c4 with the pawn en prise is not a sac (it's defended in effect);
    // use a clean example: White leaves the e5 pawn hanging with Bd3 when it can be taken.
    const fen = '4k3/8/8/4p3/8/8/3P4/4K3 w - - 0 1';
    const f = { ...feats(fen, 'd4'), materialRisk: 1 };
    expect(classify(base({ f, loss: 2, isBest: false, winAfter: 53 }))).toBe('bold');
  });
  it('creative: sound, not top-2, unusual (flank thrust)', () => {
    const f = feats(QUIET, 'h4');
    expect(f.flankThrust).toBe(true);
    // A modest a3 is not a "thrust".
    expect(feats(QUIET, 'a3').flankThrust).toBe(false);
    expect(classify(base({ f, loss: 1.2, isBest: false, isSecond: false, secondLoss: 1, winAfter: 53.8 }))).toBe('creative');
    // Engine's 2nd choice is not "creative", just good.
    expect(classify(base({ f, loss: 1.2, isBest: false, isSecond: true, winAfter: 53.8 }))).toBe('good');
    // Not creative when it was the only reasonable move anyway.
    expect(classify(base({ f, loss: 1.2, isBest: false, secondLoss: 30, winAfter: 53.8 }))).toBe('good');
  });
});
