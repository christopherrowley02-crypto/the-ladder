import { db, kvGet, kvSet, type KV, type MatchRecord } from './db';
import type { GameRecord } from '../game/types';
import type { StoredAnalysis } from '../analysis/types';
import type { LadderProgress } from '../ladder/progress';

export const BACKUP_SCHEMA = 1;

export interface Backup {
  app: 'the-ladder';
  schema: number;
  exportedAt: string;
  games: GameRecord[];
  analyses: StoredAnalysis[];
  matches: MatchRecord[];
  kv: KV[];
}

export async function exportBackup(): Promise<Backup> {
  const [games, analyses, matches, kv] = await Promise.all([db.games.toArray(), db.analyses.toArray(), db.matches.toArray(), db.kv.toArray()]);
  const b: Backup = { app: 'the-ladder', schema: BACKUP_SCHEMA, exportedAt: new Date().toISOString(), games, analyses, matches, kv: kv.filter((k) => k.key !== 'lastExport') };
  await kvSet('lastExport', { at: Date.now(), games: games.length });
  return b;
}

export function validateBackup(x: unknown): Backup {
  const b = x as Partial<Backup>;
  if (!b || b.app !== 'the-ladder') throw new Error('Not a backup from The Ladder.');
  if (typeof b.schema !== 'number' || b.schema > BACKUP_SCHEMA) throw new Error('This backup was made by a newer version of the app.');
  if (!Array.isArray(b.games) || !Array.isArray(b.analyses) || !Array.isArray(b.matches) || !Array.isArray(b.kv)) throw new Error('Backup is incomplete.');
  for (const g of b.games) if (!g.uuid || !Array.isArray(g.moves)) throw new Error('Backup contains a malformed game.');
  return b as Backup;
}

/**
 * Restore a backup.
 * - replace: wipe local data, then load the backup exactly.
 * - merge: add games not already present (matched by uuid), remapping ids; ladder
 *   progress takes the furthest of both; local settings are kept.
 */
export async function importBackup(raw: unknown, mode: 'replace' | 'merge'): Promise<{ added: number; skipped: number }> {
  const b = validateBackup(raw);
  if (mode === 'replace') {
    await db.transaction('rw', [db.games, db.analyses, db.matches, db.kv], async () => {
      await Promise.all([db.games.clear(), db.analyses.clear(), db.matches.clear(), db.kv.clear()]);
      await db.games.bulkAdd(b.games);
      await db.analyses.bulkAdd(b.analyses);
      await db.matches.bulkAdd(b.matches);
      await db.kv.bulkAdd(b.kv);
    });
    return { added: b.games.length, skipped: 0 };
  }
  let added = 0;
  let skipped = 0;
  await db.transaction('rw', [db.games, db.analyses, db.matches, db.kv], async () => {
    const existing = new Set((await db.games.toArray()).map((g) => g.uuid));
    const idMap = new Map<number, number>();
    for (const g of b.games) {
      if (existing.has(g.uuid)) {
        skipped++;
        continue;
      }
      const { id: oldId, ...rest } = g;
      const newId = await db.games.add(rest as GameRecord);
      if (oldId !== undefined) idMap.set(oldId, newId);
      added++;
    }
    for (const a of b.analyses) {
      const nid = idMap.get(a.gameId);
      if (nid !== undefined) await db.analyses.put({ ...a, gameId: nid });
    }
    for (const m of b.matches) {
      if (await db.matches.get(m.id)) continue;
      await db.matches.add({ ...m, gameIds: m.gameIds.map((id) => idMap.get(id) ?? -1).filter((id) => id >= 0) });
    }
    const theirs = b.kv.find((k) => k.key === 'ladder')?.value as LadderProgress | undefined;
    if (theirs) {
      const mine = await kvGet<LadderProgress>('ladder', { highestUnlocked: 0, cleared: [] });
      await kvSet<LadderProgress>('ladder', {
        highestUnlocked: Math.max(mine.highestUnlocked, theirs.highestUnlocked),
        cleared: [...new Set([...mine.cleared, ...theirs.cleared])].sort((x, y) => x - y),
      });
    }
  });
  return { added, skipped };
}

/** All games as one PGN file. */
export async function exportAllPgn(): Promise<string> {
  const games = await db.games.orderBy('createdAt').toArray();
  return games.map((g) => g.pgn.trim()).join('\n\n') + '\n';
}

/** Number of games played since the last backup (for the reminder). */
export async function gamesSinceBackup(): Promise<number> {
  const last = await kvGet<{ at: number; games: number } | null>('lastExport', null);
  const n = await db.games.count();
  return last ? n - last.games : n;
}
