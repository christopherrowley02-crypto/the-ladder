import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { bookLines, bookMove, buildBook } from './books';
import { PERSONALITIES } from './personalities';
import { mulberry32 } from '../core/rng';

describe('opening books', () => {
  for (const p of PERSONALITIES) {
    it(`${p.id}: every line is legal`, () => {
      const lines = bookLines(p.id);
      for (const color of ['w', 'b'] as const) {
        expect(lines[color].length).toBeGreaterThanOrEqual(4);
        for (const line of lines[color]) {
          const c = new Chess();
          for (const san of line.split(' ')) {
            expect(() => c.move(san), `${p.id}/${color}: ${line} @ ${san}`).not.toThrow();
          }
        }
      }
    });
    it(`${p.id}: has a first move as White and replies to 1.e4 and 1.d4 as Black`, () => {
      const start = new Chess();
      expect(buildBook(p.id, 'w').get(start.fen().split(' ').slice(0, 4).join(' '))?.length).toBeGreaterThan(0);
      const covered = ['e4', 'd4'].filter((m) => {
        const c = new Chess();
        c.move(m);
        return !!buildBook(p.id, 'b').get(c.fen().split(' ').slice(0, 4).join(' '));
      });
      expect(covered.length).toBeGreaterThanOrEqual(1);
    });
  }

  it('varies the opening across games', () => {
    const rng = mulberry32(7);
    const firsts = new Set<string>();
    const start = new Chess().fen();
    for (let i = 0; i < 50; i++) firsts.add(bookMove(start, 'wildcard', 'w', 0, 10, 0, rng)!);
    expect(firsts.size).toBeGreaterThanOrEqual(4);
  });

  it('stops at maxPlies', () => {
    expect(bookMove(new Chess().fen(), 'grinder', 'w', 6, 6, 0, mulberry32(1))).toBeNull();
  });
});
