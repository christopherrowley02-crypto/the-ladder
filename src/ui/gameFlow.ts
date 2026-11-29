import { GameSession } from '../game/GameSession';
import { getTimeControl } from '../core/timeControl';
import type { Color } from '../game/clock';
import type { GameMode, GameRecord } from '../game/types';
import { db, kvGet, kvSet } from '../db/db';
import type { MoveRecord } from '../game/types';
import { setActiveSession } from './activeGame';
import { createOpponent } from './opponents';
import { playMoveSound } from './sound';

export interface StartOptions {
  opponentId: string;
  tcId: string;
  color: Color | 'random';
  mode: GameMode;
  matchId?: string;
  rungIndex?: number;
  playerName: string;
  sound: boolean;
  /** Rating of the mirror bot (Play vs Yourself), so a reloaded game can be resumed. */
  mirrorRating?: number;
}

type EndHook = (record: GameRecord) => Promise<void> | void;
const endHooks: EndHook[] = [];
/** Other modules (ladder, analysis queue) register here to react to finished games. */
export function onGameSaved(h: EndHook): void {
  endHooks.push(h);
}

export interface StartedGame {
  session: GameSession;
  saved: Promise<number>;
}

const savedIds = new WeakMap<GameSession, Promise<number>>();
export function savedIdOf(s: GameSession): Promise<number> | undefined {
  return savedIds.get(s);
}

/** Snapshot of the game in progress, saved after every move so a reload can't lose it. */
export interface SavedGame {
  options: StartOptions & { color: Color };
  moves: MoveRecord[];
  remaining: Record<Color, number>;
  createdAt: number;
  uuid: string;
  opponentName: string;
}

const SAVED_KEY = 'activeGame';

export async function getSavedGame(): Promise<SavedGame | null> {
  return kvGet<SavedGame | null>(SAVED_KEY, null);
}

export async function clearSavedGame(): Promise<void> {
  await kvSet(SAVED_KEY, null);
}

export function resumeSavedGame(saved: SavedGame): GameSession {
  return startGame(saved.options, { moves: saved.moves, remaining: saved.remaining, createdAt: saved.createdAt, uuid: saved.uuid });
}

/** Record an unfinished game as resigned (keeps ladder matches honest). */
export function resignSavedGame(saved: SavedGame): void {
  const s = resumeSavedGame(saved);
  s.resign();
  setActiveSession(null);
}

export function startGame(o: StartOptions, restore?: NonNullable<ConstructorParameters<typeof GameSession>[0]['restore']>): GameSession {
  const userColor: Color = o.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : o.color;
  const opponent = createOpponent(o.opponentId, getTimeControl(o.tcId).category);
  let resolveSaved!: (id: number) => void;
  const saved = new Promise<number>((r) => (resolveSaved = r));
  const session = new GameSession({
    tc: getTimeControl(o.tcId),
    userColor,
    opponent,
    user: { kind: 'human', name: o.playerName || 'You' },
    mode: o.mode,
    ...(o.matchId ? { matchId: o.matchId } : {}),
    ...(o.rungIndex !== undefined ? { rungIndex: o.rungIndex } : {}),
    ...(restore ? { restore } : {}),
    onMove: (_m, info) => {
      if (o.sound) playMoveSound(info);
      if (!session.over) {
        const snap = session.snapshot();
        void kvSet<SavedGame>(SAVED_KEY, { options: { ...o, color: userColor }, ...snap, opponentName: opponent.info.name });
      }
    },
    onEnd: async (rec) => {
      await clearSavedGame();
      // Games with no user moves are aborted, not recorded.
      const userMoves = rec.moves.filter((m) => m.color === userColor).length;
      if (userMoves === 0) {
        resolveSaved(-1);
        return;
      }
      const id = await db.games.add(rec as GameRecord);
      const full = { ...(rec as GameRecord), id };
      for (const h of endHooks) {
        try {
          await h(full);
        } catch (e) {
          console.error('end hook failed', e);
        }
      }
      resolveSaved(id);
    },
  });
  savedIds.set(session, saved);
  setActiveSession(session);
  void session.start();
  return session;
}
