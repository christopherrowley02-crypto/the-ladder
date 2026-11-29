import { db } from './db';

/**
 * "Start over": erase every game, analysis, match, ladder/placement progress and the game
 * in progress. With keepSettings your preferences and character stay; otherwise the app
 * returns to the welcome screen as if freshly installed.
 */
export async function resetAll({ keepSettings }: { keepSettings: boolean }): Promise<void> {
  await db.transaction('rw', db.games, db.analyses, db.matches, db.kv, async () => {
    await Promise.all([db.games.clear(), db.analyses.clear(), db.matches.clear()]);
    if (keepSettings) await db.kv.where('key').notEqual('settings').delete();
    else await db.kv.clear();
  });
}
