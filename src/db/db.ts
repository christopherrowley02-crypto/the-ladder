import Dexie, { type Table } from 'dexie';
import type { GameRecord } from '../game/types';
import type { StoredAnalysis } from '../analysis/types';

export interface MatchRecord {
  id: string;
  rungIndex: number;
  botId: string;
  /** Games in the match, in order (GameRecord ids). */
  gameIds: number[];
  bestOf: number;
  status: 'active' | 'won' | 'lost' | 'drawn';
  createdAt: number;
  endedAt?: number;
  tcId: string;
  /** User's colour in game 1; colours alternate. */
  firstColor: 'w' | 'b';
}

export interface KV {
  key: string;
  value: unknown;
}

/** All persistent data lives here (IndexedDB via Dexie). */
export class LadderDB extends Dexie {
  games!: Table<GameRecord, number>;
  analyses!: Table<StoredAnalysis, number>;
  matches!: Table<MatchRecord, string>;
  kv!: Table<KV, string>;

  constructor(name = 'the-ladder') {
    super(name);
    this.version(1).stores({
      games: '++id, uuid, createdAt, botId, category, mode, matchId, analysisStatus',
      analyses: 'gameId, version',
      matches: 'id, rungIndex, status, createdAt',
      kv: 'key',
    });
  }
}

export const db = new LadderDB();
// Debug/automation handle (used by the headless browser checks).
(globalThis as { __ladderDb?: LadderDB }).__ladderDb = db;

export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key);
  return row ? (row.value as T) : fallback;
}

export async function kvSet<T>(key: string, value: T): Promise<void> {
  await db.kv.put({ key, value });
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* ignore */
  }
  return false;
}
