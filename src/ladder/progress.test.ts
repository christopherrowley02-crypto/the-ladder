import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { getProgress, onLadderGameSaved, startMatch, activeMatch } from './progress';
import type { GameRecord } from '../game/types';

let n = 0;
async function addGame(matchId: string, rungIndex: number, result: GameRecord['result'], userColor: 'w' | 'b' = 'w'): Promise<GameRecord> {
  const g: GameRecord = {
    uuid: `g${n++}`,
    createdAt: Date.now() + n,
    endedAt: Date.now() + n,
    white: { kind: 'human', name: 'You' },
    black: { kind: 'bot', botId: 'pip', name: 'Pip', rating: 400 },
    userColor,
    tcId: '3+0',
    category: 'blitz',
    baseSec: 180,
    incSec: 0,
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    moves: [],
    result,
    termination: 'resignation',
    mode: 'ladder',
    matchId,
    rungIndex,
    botId: 'pip',
    pgn: '',
    analysisStatus: 'none',
  };
  g.id = await db.games.add(g);
  return g;
}

describe('ladder progression', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('starts at rung 0 and unlocks rung 1 after winning the match', async () => {
    expect((await getProgress()).highestUnlocked).toBe(0);
    const m = await startMatch(0, 3, '3+0');
    let r = await onLadderGameSaved(await addGame(m.id, 0, '1-0'));
    expect(r?.status.outcome).toBeNull();
    r = await onLadderGameSaved(await addGame(m.id, 0, '1/2-1/2'));
    expect(r?.status.outcome).toBeNull();
    r = await onLadderGameSaved(await addGame(m.id, 0, '1-0'));
    expect(r?.status.outcome).toBe('won');
    expect(r?.unlocked).toBe(1);
    const p = await getProgress();
    expect(p.highestUnlocked).toBe(1);
    expect(p.cleared).toEqual([0]);
    expect(await activeMatch(0)).toBeUndefined();
  });

  it('losing a match never moves you down', async () => {
    const m = await startMatch(0, 3, '3+0');
    await onLadderGameSaved(await addGame(m.id, 0, '0-1'));
    const r = await onLadderGameSaved(await addGame(m.id, 0, '0-1'));
    expect(r?.status.outcome).toBe('lost');
    expect((await getProgress()).highestUnlocked).toBe(0);
  });

  it('ignores free games and replays of cleared rungs do not change progress', async () => {
    const m = await startMatch(0, 3, '3+0');
    await onLadderGameSaved(await addGame(m.id, 0, '1-0'));
    await onLadderGameSaved(await addGame(m.id, 0, '1-0'));
    const m2 = await startMatch(0, 3, '3+0');
    await onLadderGameSaved(await addGame(m2.id, 0, '1-0'));
    await onLadderGameSaved(await addGame(m2.id, 0, '1-0'));
    expect((await getProgress()).highestUnlocked).toBe(1);
    const free = await addGame(m.id, 0, '1-0');
    free.mode = 'free';
    expect(await onLadderGameSaved(free)).toBeNull();
  });

  it('resumes the same active match', async () => {
    const a = await startMatch(2, 5, '5+3');
    const b = await startMatch(2, 5, '5+3');
    expect(a.id).toBe(b.id);
  });
});
