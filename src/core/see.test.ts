import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { exchangeGain, maxHanging, moveExchangeValue } from './see';

describe('exchangeGain', () => {
  it('wins an undefended piece', () => {
    // White rook a1 can take undefended knight on a5.
    const c = new Chess('4k3/8/8/n7/8/8/8/R3K3 w - - 0 1');
    expect(exchangeGain(c, 'a5')).toBe(3);
  });
  it('does not "win" a defended pawn with the queen', () => {
    // Pawn d5 defended by pawn e6; only the queen attacks it.
    const c = new Chess('4k3/8/4p3/3p4/8/8/3Q4/4K3 w - - 0 1');
    expect(exchangeGain(c, 'd5')).toBe(0);
  });
  it('respects pins (pinned defender does not count)', () => {
    // Knight f6 defends d5 but is pinned to the king on d8 by Bh4, so Rxd5 wins the pawn.
    const c = new Chess('3k4/8/5n2/3p4/7B/8/8/3RK3 w - - 0 1');
    expect(exchangeGain(c, 'd5')).toBe(1);
  });
  it('accounts for x-ray recaptures', () => {
    // White rooks doubled on the d-file vs black rook d8 defending pawn d5 once.
    const c = new Chess('3rk3/8/8/3p4/8/8/3R4/3RK3 w - - 0 1');
    // RxP, RxR, RxR: white wins pawn + rook - rook = 1
    expect(exchangeGain(c, 'd5')).toBe(1);
  });
});

describe('moveExchangeValue', () => {
  it('flags moving a knight to a square attacked by a pawn', () => {
    const c = new Chess('4k3/8/4p3/8/8/2N5/8/4K3 w - - 0 1');
    expect(moveExchangeValue(c, 'c3d5')).toBe(-3);
    expect(moveExchangeValue(c, 'c3e4')).toBe(0);
  });
  it('values winning captures', () => {
    const c = new Chess('4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1');
    expect(moveExchangeValue(c, 'c3d5')).toBe(9);
  });
});

describe('maxHanging', () => {
  it('finds the biggest loose enemy piece', () => {
    const c = new Chess('4k3/8/8/n2q4/8/8/8/R2RK3 w - - 0 1');
    const h = maxHanging(c);
    expect(h.square).toBe('d5');
    expect(h.gain).toBe(9);
  });
  it('returns 0 when nothing hangs', () => {
    expect(maxHanging(new Chess()).gain).toBe(0);
  });
});
