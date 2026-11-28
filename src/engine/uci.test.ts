import { describe, expect, it } from 'vitest';
import { parseBestMove, parseInfo, scoreToCp } from './uci';

describe('parseInfo', () => {
  it('parses a multipv cp line', () => {
    const l = parseInfo(
      'info depth 12 seldepth 18 multipv 3 score cp -24 nodes 100013 nps 917550 hashfull 15 time 109 pv d1e2 a8c8 a2a3',
    );
    expect(l).toEqual({
      depth: 12,
      seldepth: 18,
      multipv: 3,
      score: { type: 'cp', value: -24 },
      nodes: 100013,
      nps: 917550,
      timeMs: 109,
      pv: ['d1e2', 'a8c8', 'a2a3'],
    });
  });
  it('parses mate scores and bounds', () => {
    const l = parseInfo('info depth 5 multipv 1 score mate -2 upperbound nodes 10 pv e1e2 d8d1');
    expect(l?.score).toEqual({ type: 'mate', value: -2 });
    expect(l?.bound).toBe('upper');
  });
  it('ignores info strings and lines without pv', () => {
    expect(parseInfo('info string NNUE evaluation using nn-xyz')).toBeNull();
    expect(parseInfo('info depth 0 score mate 0')).toBeNull();
    expect(parseInfo('readyok')).toBeNull();
  });
});

describe('parseBestMove', () => {
  it('parses bestmove with and without ponder', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toEqual({ bestmove: 'e2e4', ponder: 'e7e5' });
    expect(parseBestMove('bestmove a7a8q')).toEqual({ bestmove: 'a7a8q' });
    expect(parseBestMove('info depth 1')).toBeNull();
  });
});

describe('scoreToCp', () => {
  it('orders mates above any cp score and faster mates higher', () => {
    expect(scoreToCp({ type: 'mate', value: 1 })).toBeGreaterThan(scoreToCp({ type: 'mate', value: 3 }));
    expect(scoreToCp({ type: 'mate', value: 10 })).toBeGreaterThan(5000);
    expect(scoreToCp({ type: 'mate', value: -1 })).toBeLessThan(scoreToCp({ type: 'mate', value: -4 }));
    expect(scoreToCp({ type: 'cp', value: 37 })).toBe(37);
  });
});
