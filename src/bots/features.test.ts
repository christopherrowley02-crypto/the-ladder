import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { moveFeatures } from './features';

function feat(fen: string, san: string, ply = 20, lastOwnMove?: string) {
  const c = new Chess(fen);
  const mv = c.moves({ verbose: true }).find((m) => m.san === san);
  if (!mv) throw new Error(`no move ${san}`);
  return moveFeatures(fen, mv, { ply, ...(lastOwnMove ? { lastOwnMove } : {}) });
}

describe('moveFeatures', () => {
  it('detects a piece left en prise', () => {
    // Nd5?? walks into the e6 pawn.
    const f = feat('4k3/8/4p3/8/8/2N5/8/4K3 w - - 0 1', 'Nd5');
    expect(f.exchange).toBe(-3);
    expect(f.leavesHanging).toBe(3);
    expect(f.sacrifice).toBe(true);
  });
  it('recognises a queen trade and checks', () => {
    const f = feat('3qk3/8/8/8/8/8/8/3QK3 w - - 0 1', 'Qxd8+');
    expect(f.queenTrade).toBe(true);
    expect(f.check).toBe(true);
    expect(f.capture).toBe(9);
  });
  it('labels development, center pawns and flank pawns in the opening', () => {
    const start = new Chess().fen();
    expect(feat(start, 'Nf3', 0).developing).toBe(true);
    expect(feat(start, 'e4', 0).centerPawn).toBe(true);
    expect(feat(start, 'h4', 0).flankPawn).toBe(true);
    expect(feat(start, 'Na3', 0).rim).toBe(true);
  });
  it('detects rescuing an attacked piece and the same-piece habit', () => {
    // Black knight on e5 attacked by pawn d4: Nc6 rescues it.
    const fen = 'r1bqkbnr/pppp1ppp/8/4n3/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 3';
    const f = feat(fen, 'Nc6', 5, 'c6e5');
    expect(f.rescues).toBe(true);
    expect(f.samePiece).toBe(true);
    expect(f.retreat).toBe(true);
  });
  it('counts threats created by the moved piece', () => {
    // Nc7+ forks king and rook a8.
    const f = feat('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'Nc7+');
    expect(f.check).toBe(true);
    expect(f.threats).toBeGreaterThanOrEqual(1);
  });
});
