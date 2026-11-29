import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, kvGet, kvSet } from './db';
import { resetAll } from './reset';
import type { GameRecord } from '../game/types';

const game = { uuid: 'a', createdAt: 1, moves: [], result: '1-0', mode: 'ladder' } as unknown as GameRecord;

async function seed() {
  const id = await db.games.add(game);
  await db.analyses.put({ gameId: id, version: 1, preset: 'standard', createdAt: 1, data: {} });
  await db.matches.add({ id: 'm1', rungIndex: 0, botId: 'pip', gameIds: [id], bestOf: 3, status: 'active', createdAt: 1, tcId: '3+0', firstColor: 'w' });
  await kvSet('ladder', { highestUnlocked: 7, cleared: [0, 1] });
  await kvSet('placement', { games: [1] });
  await kvSet('activeGame', { x: 1 });
  await kvSet('settings', { avatarId: 'ember', boardTheme: 'wood' });
}

describe('resetAll', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await seed();
  });

  it('wipes progress but keeps settings when asked', async () => {
    await resetAll({ keepSettings: true });
    expect(await db.games.count()).toBe(0);
    expect(await db.analyses.count()).toBe(0);
    expect(await db.matches.count()).toBe(0);
    expect(await kvGet('ladder', null)).toBeNull();
    expect(await kvGet('placement', null)).toBeNull();
    expect(await kvGet('activeGame', null)).toBeNull();
    expect(await kvGet<{ avatarId: string } | null>('settings', null)).toEqual({ avatarId: 'ember', boardTheme: 'wood' });
  });

  it('wipes everything, settings included', async () => {
    await resetAll({ keepSettings: false });
    expect(await db.kv.count()).toBe(0);
    expect(await db.games.count()).toBe(0);
  });
});
