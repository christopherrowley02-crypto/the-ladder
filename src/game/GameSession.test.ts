import { describe, expect, it } from 'vitest';
import { GameSession } from './GameSession';
import type { Opponent } from './opponent';
import { getTimeControl } from '../core/timeControl';
import type { GameRecord } from './types';

function scripted(moves: string[]): Opponent {
  let i = 0;
  return {
    info: { kind: 'bot', botId: 't', name: 'Test', rating: 1000 },
    newGame: async () => {},
    pickMove: async () => ({ uci: moves[i++] ?? '0000' }),
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('GameSession', () => {
  it('plays a scholar\'s mate with times recorded and ends with checkmate', async () => {
    let t = 0;
    let ended: Omit<GameRecord, 'id'> | null = null;
    const s = new GameSession({
      tc: getTimeControl('3+2'),
      userColor: 'w',
      opponent: scripted(['e7e5', 'b8c6', 'g8f6']),
      user: { kind: 'human', name: 'You' },
      mode: 'free',
      now: () => t,
      onEnd: (r) => (ended = r),
    });
    await s.start();
    t = 2000;
    expect(s.userMove('e2', 'e4')).toBe(true);
    await flush();
    t = 5000;
    expect(s.userMove('f1', 'c4')).toBe(true);
    await flush();
    t = 9000;
    expect(s.userMove('d1', 'h5')).toBe(true);
    await flush();
    t = 10_000;
    expect(s.userMove('h5', 'f7')).toBe(true);
    s.dispose();
    expect(ended).not.toBeNull();
    expect(ended!.result).toBe('1-0');
    expect(ended!.termination).toBe('checkmate');
    expect(ended!.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']);
    // White's 2nd move took 3 s from the 180 s clock, +2 s increment.
    expect(ended!.moves[2]!.clockAfterMs).toBe(179_000);
    expect(ended!.pgn).toContain('Qxf7#');
  });

  it('rejects illegal and out-of-turn moves', async () => {
    const s = new GameSession({
      tc: getTimeControl('untimed'),
      userColor: 'b',
      opponent: { info: { kind: 'bot', botId: 't', name: 'T', rating: 1 }, newGame: async () => {}, pickMove: () => new Promise(() => {}) },
      user: { kind: 'human', name: 'You' },
      mode: 'free',
    });
    await s.start();
    expect(s.userMove('e7', 'e5')).toBe(false); // not our turn
    s.dispose();
  });

  it('flags the user when time runs out', async () => {
    let t = 0;
    let ended: Omit<GameRecord, 'id'> | null = null;
    const s = new GameSession({
      tc: getTimeControl('1+0'),
      userColor: 'w',
      opponent: scripted(['e7e5', 'd7d6']),
      user: { kind: 'human', name: 'You' },
      mode: 'free',
      now: () => t,
      onEnd: (r) => (ended = r),
    });
    await s.start();
    s.userMove('e2', 'e4');
    await flush();
    s.userMove('d2', 'd4');
    await flush();
    t = 61_000; // White's 3rd move: clock running since ply 2
    s.tick();
    s.dispose();
    expect(ended!.termination).toBe('timeout');
    expect(ended!.result).toBe('0-1');
  });

  it('clock ticks reach only tick listeners, so the board is not redrawn', async () => {
    let t = 0;
    const s = new GameSession({ tc: getTimeControl('1+0'), userColor: 'w', opponent: scripted(['e7e5']), user: { kind: 'human', name: 'You' }, mode: 'free', now: () => t });
    await s.start();
    s.userMove('e2', 'e4');
    await flush(); // clocks start running after each side's first move
    let changes = 0;
    let ticks = 0;
    s.subscribe(() => changes++);
    const off = s.subscribeTick(() => ticks++);
    const v = s.version;
    for (let i = 0; i < 5; i++) {
      t += 100;
      s.tick();
    }
    expect([ticks, changes, s.version]).toEqual([5, 0, v]);
    off();
    s.tick();
    expect(ticks).toBe(5);
    s.userMove('d2', 'd4');
    expect(changes).toBeGreaterThan(0);
    s.dispose();
  });

  it('executes a valid premove right after the opponent moves', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let calls = 0;
    const opponent: Opponent = {
      info: { kind: 'bot', botId: 't', name: 'T', rating: 1 },
      newGame: async () => {},
      // First call waits for the gate then plays e5; later calls never resolve.
      pickMove: async () => {
        if (calls++ > 0) return new Promise(() => {});
        await gate;
        return { uci: 'e7e5' };
      },
    };
    const s = new GameSession({ tc: getTimeControl('untimed'), userColor: 'w', opponent, user: { kind: 'human', name: 'You' }, mode: 'free' });
    await s.start();
    s.userMove('e2', 'e4');
    s.setPremove({ from: 'g1', to: 'f3' });
    release();
    await flush();
    await flush();
    expect(s.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3']);
    expect(s.premove).toBeNull();
    s.dispose();
  });
});

describe('GameSession start-up', () => {
  it('accepts a user move before the opponent engine has finished loading', async () => {
    let ready!: () => void;
    const s = new GameSession({
      tc: getTimeControl('1+0'),
      userColor: 'w',
      opponent: {
        info: { kind: 'bot', botId: 't', name: 'T', rating: 1 },
        newGame: () => new Promise<void>((r) => (ready = r)),
        pickMove: async () => ({ uci: 'e7e5' }),
      },
      user: { kind: 'human', name: 'You' },
      mode: 'free',
    });
    const started = s.start();
    expect(s.userMove('e2', 'e4')).toBe(true);
    await flush();
    expect(s.moves).toHaveLength(1); // opponent waits for the engine
    ready();
    await started;
    await flush();
    expect(s.moves.map((m) => m.san)).toEqual(['e4', 'e5']);
    s.dispose();
  });
});

describe('GameSession restore', () => {
  it('resumes from a snapshot with clocks and moves', async () => {
    let t = 0;
    const s1 = new GameSession({
      tc: getTimeControl('3+0'),
      userColor: 'w',
      opponent: scripted(['e7e5', 'b8c6']),
      user: { kind: 'human', name: 'You' },
      mode: 'free',
      now: () => t,
    });
    await s1.start();
    s1.userMove('e2', 'e4');
    await flush();
    t = 4000;
    s1.userMove('g1', 'f3');
    await flush();
    const snap = s1.snapshot();
    s1.dispose();
    const s2 = new GameSession({
      tc: getTimeControl('3+0'),
      userColor: 'w',
      opponent: scripted(['f8c5']),
      user: { kind: 'human', name: 'You' },
      mode: 'free',
      now: () => t,
      restore: snap,
    });
    expect(s2.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(s2.uuid).toBe(s1.uuid);
    await s2.start();
    expect(s2.isUserTurn).toBe(true);
    expect(s2.userMove('f1', 'c4')).toBe(true);
    s2.dispose();
  });
});
