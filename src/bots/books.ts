import { Chess } from 'chess.js';
import type { PersonalityId } from './personalities';
import { positionKey } from './features';
import { weightedIndex, type Rng } from '../core/rng';

/**
 * Small personality books. Each line is a SAN sequence from the start position.
 * A line contributes the bot's moves only (for the colour it's listed under); the
 * opponent's moves are just the expected replies. Lines are validated by tests.
 */
type Lines = { w: string[]; b: string[] };

const BOOKS: Record<PersonalityId, Lines> = {
  attacker: {
    w: [
      'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5',
      'e4 e5 f4 exf4 Nf3 d6 d4 g5 h4',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+',
      'e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2',
      'e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4',
      'e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 Bc4',
      'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 h4',
      'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2',
      'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3',
    ],
    b: [
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5',
      'd4 Nf6 c4 e5 dxe5 Ng4 Nf3 Bc5',
      'd4 d5 c4 e5 dxe5 d4',
      'c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5',
      'Nf3 d5 g3 Bg4 Bg2 Nd7',
    ],
  },
  grinder: {
    w: [
      'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4',
      'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3',
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3',
      'e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7 Re1',
      'd4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7 O-O O-O',
    ],
    b: [
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6',
      'e4 e6 d4 d5 Nc3 Be7 Nf3 Nf6',
      'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6',
      'd4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7',
      'c4 c6 e4 d5 exd5 cxd5 d4 Nf6',
      'Nf3 d5 d4 Nf6 c4 e6 Nc3 Be7',
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6',
    ],
  },
  trapper: {
    w: [
      'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5',
      'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7',
      'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Bd7',
      'e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7 O-O',
      'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5 Qf3',
      'd4 d5 Bf4 Nf6 e3 c5 Nd2 Nc6 c3',
    ],
    b: [
      'e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6 d3 Bc5',
      'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5',
      'd4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+',
      'd4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+',
      'd4 d5 c4 e5 dxe5 d4 Nf3 Nc6',
      'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4',
      'c4 e5 Nc3 Nc6 g3 f5',
    ],
  },
  turtle: {
    w: [
      'c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2 Nb6 Nf3',
      'd4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3 Nc6 Nbd2',
      'Nf3 d5 g3 Nf6 Bg2 c5 O-O Nc6 d3 e5',
      'd4 Nf6 Nf3 e6 Bf4 c5 e3 Nc6 c3',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 c3 d6 O-O',
    ],
    b: [
      'e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7 O-O O-O',
      'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7',
      'c4 c6 Nf3 d5 e3 Nf6',
      'Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O',
      'e4 e6 d4 d5 Nd2 Be7',
    ],
  },
  endgame: {
    w: [
      'e4 e6 d4 d5 exd5 exd5 Bd3 Nc6 c3 Bd6 Nf3',
      'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4',
      'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3',
      'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8',
      'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4',
      'd4 Nf6 c4 e6 Nf3 d5 Nc3 c6 cxd5 exd5',
    ],
    b: [
      'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8',
      'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6',
      'd4 d5 c4 dxc4 e3 Nf6 Bxc4 e6 Nf3 c5 O-O a6',
      'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5',
      'c4 e5 Nc3 Nf6 Nf3 Nc6',
      'e4 c6 d4 d5 exd5 cxd5',
    ],
  },
  greedy: {
    w: [
      'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5',
      'e4 e5 f4 exf4 Nf3 g5',
      'd4 d5 c4 dxc4 e4 e5 Nf3 exd4 Bxc4',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4',
      'e4 c5 Nf3 d6 d4 cxd4 Qxd4 Nc6 Bb5',
      'e4 d5 exd5 Qxd5 Nc3 Qa5',
    ],
    b: [
      'e4 e5 f4 exf4 Nf3 g5',
      'd4 d5 c4 dxc4 e3 b5 a4 c6',
      'e4 c5 d4 cxd4 c3 dxc3 Nxc3',
      'e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Qb6',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5',
    ],
  },
  wildcard: {
    w: [
      'f4 d5 Nf3 Nf6 e3 g6 b3 Bg7 Bb2',
      'b3 e5 Bb2 Nc6 e3 d5 Bb5',
      'g3 d5 Bg2 e5 d3 Nf6 Nd2',
      'e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6',
      'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4',
      'd4 d5 Bg5 h6 Bh4 c5',
      'Nc3 d5 e4 d4 Nce2 e5',
    ],
    b: [
      'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 Bf5',
      'e4 Nf6 e5 Nd5 d4 d6 Nf3 g6',
      'e4 g6 d4 Bg7 Nc3 d6 f4 a6',
      'd4 f5 c4 Nf6 g3 e6 Bg2 Be7',
      'd4 f5 Nf3 Nf6 g3 g6',
      'c4 f5 Nc3 Nf6 g3 g6',
      'Nf3 f5 g3 Nf6 Bg2 g6',
      'e4 Nc6 d4 d5 Nc3 dxe4 d5 Ne5',
    ],
  },
  balanced: {
    w: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3',
      'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 a6 e3 b5',
      'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3',
      'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5',
    ],
    b: [
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6',
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O',
      'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5',
      'd4 Nf6 c4 e6 Nf3 d5 Nc3 Be7 Bf4 O-O',
      'c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2 Nb6',
      'Nf3 Nf6 c4 e6 Nc3 d5 d4 Be7',
    ],
  },
};

export interface BookEntry {
  uci: string;
  weight: number;
}

const cache = new Map<string, Map<string, BookEntry[]>>();

/** Build position → candidate moves for one personality and colour. */
export function buildBook(id: PersonalityId, color: 'w' | 'b'): Map<string, BookEntry[]> {
  const key = `${id}:${color}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const book = new Map<string, BookEntry[]>();
  for (const line of BOOKS[id][color]) {
    const c = new Chess();
    for (const san of line.split(' ')) {
      const before = positionKey(c.fen());
      const mover = c.turn();
      const m = c.move(san);
      if (mover !== color) continue;
      const entries = book.get(before) ?? [];
      const e = entries.find((x) => x.uci === m.lan);
      if (e) e.weight++;
      else entries.push({ uci: m.lan, weight: 1 });
      book.set(before, entries);
    }
  }
  cache.set(key, book);
  return book;
}

export function bookLines(id: PersonalityId): Lines {
  return BOOKS[id];
}

/**
 * Pick a book move, or null when out of book or the bot decides to leave theory.
 * `ply` is the 0-based ply about to be played.
 */
export function bookMove(fen: string, id: PersonalityId, color: 'w' | 'b', ply: number, maxPlies: number, exitChance: number, rng: Rng): string | null {
  if (ply >= maxPlies) return null;
  if (ply >= 2 && rng.next() < exitChance) return null;
  const entries = buildBook(id, color).get(positionKey(fen));
  if (!entries?.length) return null;
  return entries[weightedIndex(entries.map((e) => e.weight), rng)]!.uci;
}
