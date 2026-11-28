import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, kvGet, kvSet } from './db';
import { exportBackup, gamesSinceBackup, importBackup } from './backup';
import type { GameRecord } from '../game/types';

const game = (uuid: string): GameRecord =>
  ({ uuid, createdAt: 1, endedAt: 2, white: { kind: 'human', name: 'You' }, black: { kind: 'bot', botId: 'pip', name: 'Pip', rating: 400 }, userColor: 'w', tcId: '3+0', category: 'blitz', baseSec: 180, incSec: 0, startFen: '', moves: [], result: '1-0', termination: 'resignation', mode: 'ladder', pgn: '[Event "x"]\n\n1-0', analysisStatus: 'done' }) as GameRecord;

describe('backup', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('round-trips everything with replace', async () => {
    const id = await db.games.add(game('a'));
    await db.analyses.put({ gameId: id, version: 1, preset: 'standard', createdAt: 1, data: { hello: 1 } });
    await db.matches.add({ id: 'm1', rungIndex: 0, botId: 'pip', gameIds: [id], bestOf: 3, status: 'active', createdAt: 1, tcId: '3+0', firstColor: 'w' });
    await kvSet('ladder', { highestUnlocked: 3, cleared: [0, 1, 2] });
    const b = JSON.parse(JSON.stringify(await exportBackup()));
    await db.delete();
    await db.open();
    await importBackup(b, 'replace');
    expect(await db.games.count()).toBe(1);
    expect((await db.analyses.get(id))?.data).toEqual({ hello: 1 });
    expect((await db.matches.get('m1'))?.gameIds).toEqual([id]);
    expect((await kvGet('ladder', { highestUnlocked: 0, cleared: [] })).highestUnlocked).toBe(3);
  });

  it('merges without duplicates and remaps ids', async () => {
    const idA = await db.games.add(game('a'));
    await db.analyses.put({ gameId: idA, version: 1, preset: 'standard', createdAt: 1, data: 'A' });
    const backup = JSON.parse(JSON.stringify(await exportBackup()));
    // Other device: has game "b" and less ladder progress.
    await db.delete();
    await db.open();
    await db.games.add(game('b'));
    await db.games.add(game('c'));
    await kvSet('ladder', { highestUnlocked: 1, cleared: [0] });
    const r = await importBackup(backup, 'merge');
    expect(r).toEqual({ added: 1, skipped: 0 });
    expect(await db.games.count()).toBe(3);
    const a = (await db.games.toArray()).find((g) => g.uuid === 'a')!;
    expect((await db.analyses.get(a.id!))?.data).toBe('A');
    // Re-importing skips.
    expect((await importBackup(backup, 'merge')).skipped).toBe(1);
  });

  it('rejects foreign files', async () => {
    await expect(importBackup({ foo: 1 }, 'replace')).rejects.toThrow(/Not a backup/);
  });

  it('counts games since the last backup', async () => {
    await db.games.add(game('a'));
    await exportBackup();
    await db.games.add(game('b'));
    expect(await gamesSinceBackup()).toBe(1);
  });
});
