import { db, kvGet, kvSet, type MatchRecord } from '../db/db';
import { ROSTER } from '../bots/roster';
import { userScore, type GameRecord } from '../game/types';
import { colorForGame, matchStatus, type MatchStatus } from './match';

export interface LadderProgress {
  /** Highest rung index you may play (0-based). */
  highestUnlocked: number;
  /** Rung indices whose match you have won at least once. */
  cleared: number[];
}

const KEY = 'ladder';
export const DEFAULT_PROGRESS: LadderProgress = { highestUnlocked: 0, cleared: [] };

export async function getProgress(): Promise<LadderProgress> {
  return { ...DEFAULT_PROGRESS, ...(await kvGet<Partial<LadderProgress>>(KEY, {})) };
}

export function bestOfFor(rungIndex: number, settings: { matchBestOf: number; bossBestOf: number }): number {
  return ROSTER[rungIndex]?.boss ? settings.bossBestOf : settings.matchBestOf;
}

export async function activeMatch(rungIndex: number): Promise<MatchRecord | undefined> {
  return db.matches.where({ rungIndex, status: 'active' }).first();
}

export async function startMatch(rungIndex: number, bestOf: number, tcId: string): Promise<MatchRecord> {
  const existing = await activeMatch(rungIndex);
  if (existing) return existing;
  const bot = ROSTER[rungIndex]!;
  const m: MatchRecord = {
    id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now()),
    rungIndex,
    botId: bot.id,
    gameIds: [],
    bestOf,
    status: 'active',
    createdAt: Date.now(),
    tcId,
    firstColor: Math.random() < 0.5 ? 'w' : 'b',
  };
  await db.matches.add(m);
  return m;
}

export async function abandonMatch(id: string): Promise<void> {
  await db.matches.update(id, { status: 'lost', endedAt: Date.now() });
}

export async function matchGames(m: MatchRecord): Promise<GameRecord[]> {
  const games = await db.games.bulkGet(m.gameIds);
  return games.filter((g): g is GameRecord => !!g);
}

export async function statusOf(m: MatchRecord): Promise<MatchStatus> {
  const games = await matchGames(m);
  return matchStatus(m.bestOf, games.map((g) => userScore(g)));
}

export function nextColor(m: MatchRecord): 'w' | 'b' {
  return colorForGame(m.firstColor, m.gameIds.length);
}

/** Called for every saved game: updates the match and ladder progress for ladder games. */
export async function onLadderGameSaved(game: GameRecord): Promise<{ status: MatchStatus; unlocked?: number } | null> {
  if (game.mode !== 'ladder' || !game.matchId || game.id === undefined) return null;
  const m = await db.matches.get(game.matchId);
  if (!m || m.status !== 'active') return null;
  const gameIds = m.gameIds.includes(game.id) ? m.gameIds : [...m.gameIds, game.id];
  const games = (await db.games.bulkGet(gameIds)).filter((g): g is GameRecord => !!g);
  const status = matchStatus(m.bestOf, games.map((g) => userScore(g)));
  const patch: Partial<MatchRecord> = { gameIds };
  let unlocked: number | undefined;
  if (status.outcome) {
    patch.status = status.outcome;
    patch.endedAt = Date.now();
    if (status.outcome === 'won') {
      const p = await getProgress();
      const cleared = p.cleared.includes(m.rungIndex) ? p.cleared : [...p.cleared, m.rungIndex];
      const highestUnlocked = Math.min(ROSTER.length - 1, Math.max(p.highestUnlocked, m.rungIndex + 1));
      if (highestUnlocked > p.highestUnlocked) unlocked = highestUnlocked;
      await kvSet<LadderProgress>(KEY, { highestUnlocked, cleared });
    }
  }
  await db.matches.update(m.id, patch);
  return unlocked === undefined ? { status } : { status, unlocked };
}

/** Unlock every rung up to `rung` (placement "jump the ladder"). Never locks anything. */
export async function unlockUpTo(rung: number): Promise<LadderProgress> {
  const p = await getProgress();
  const next = { ...p, highestUnlocked: Math.min(ROSTER.length - 1, Math.max(p.highestUnlocked, rung)) };
  await kvSet<LadderProgress>(KEY, next);
  return next;
}
