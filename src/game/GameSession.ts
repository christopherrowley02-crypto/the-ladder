import { Chess } from 'chess.js';
import { completeMove, createClock, flaggedAt, remainingAt, startTurn, stopClock, type ClockState, type Color } from './clock';
import { detectBoardEnd, resignResult, timeoutResult, uciToMove, type GameOver } from './rules';
import type { GameMode, GameRecord, MoveRecord, PlayerInfo } from './types';
import type { Opponent } from './opponent';
import type { TimeControl } from '../core/timeControl';
import { buildPgn } from './pgn';

export interface SessionOptions {
  tc: TimeControl;
  userColor: Color;
  opponent: Opponent;
  user: PlayerInfo;
  mode: GameMode;
  startFen?: string;
  matchId?: string;
  rungIndex?: number;
  now?: () => number;
  onMove?: (m: MoveRecord, info: { capture: boolean; check: boolean; byUser: boolean }) => void;
  onEnd?: (record: Omit<GameRecord, 'id'>) => void;
  /** Resume an unfinished game (after a reload): moves so far and remaining clocks. */
  restore?: { moves: MoveRecord[]; remaining: Record<Color, number>; createdAt: number; uuid: string };
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * One game between the user and an opponent: board state, clocks, premoves,
 * the opponent's turn loop, and end-of-game detection. Framework-agnostic; React
 * subscribes via `subscribe` + `version`.
 */
export class GameSession {
  readonly chess: Chess;
  readonly startFen: string;
  clock: ClockState;
  moves: MoveRecord[] = [];
  over: GameOver | null = null;
  premove: { from: string; to: string; promotion?: string } | null = null;
  opponentThinking = false;
  lastReason = '';
  version = 0;
  readonly createdAt: number;
  readonly uuid: string;
  private listeners = new Set<() => void>();
  private tickListeners = new Set<() => void>();
  private abort = new AbortController();
  private now: () => number;
  private started = false;
  private opponentReady: Promise<void> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(readonly opts: SessionOptions) {
    this.startFen = opts.startFen ?? START_FEN;
    this.chess = new Chess(this.startFen);
    this.clock = createClock(opts.tc.base, opts.tc.inc);
    this.now = opts.now ?? (() => performance.timeOrigin + performance.now());
    this.createdAt = opts.restore?.createdAt ?? Date.now();
    this.uuid = opts.restore?.uuid ?? (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));
    if (opts.restore) {
      for (const m of opts.restore.moves) this.chess.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] });
      this.moves = [...opts.restore.moves];
      this.clock = { ...this.clock, remaining: { ...opts.restore.remaining } };
    }
  }

  /** Serializable snapshot for resuming after a reload. */
  snapshot(): { moves: MoveRecord[]; remaining: Record<Color, number>; createdAt: number; uuid: string } {
    return { moves: this.moves, remaining: { w: this.remaining('w'), b: this.remaining('b') }, createdAt: this.createdAt, uuid: this.uuid };
  }

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  /**
   * Clock ticks (10 per second in timed games). Separate from `subscribe`, so only the
   * clock displays update and the board is redrawn when something on it changes.
   */
  subscribeTick = (cb: () => void): (() => void) => {
    this.tickListeners.add(cb);
    return () => this.tickListeners.delete(cb);
  };

  private emit(): void {
    this.version++;
    for (const l of this.listeners) l();
  }

  get turn(): Color {
    return this.chess.turn();
  }

  get isUserTurn(): boolean {
    return this.started && !this.over && this.turn === this.opts.userColor && this.clock.running === this.opts.userColor;
  }

  remaining(color: Color): number {
    return remainingAt(this.clock, color, this.now());
  }

  /**
   * Start the game. The user's turn begins immediately (they can move while the
   * engine is still loading); the opponent's first turn waits for `newGame()`.
   */
  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    this.opponentReady = this.opts.opponent.newGame();
    this.beginTurn();
    if (!this.clock.untimedGame) this.tickTimer = setInterval(() => this.tick(), 100);
    await this.opponentReady;
  }

  private beginTurn(): void {
    this.clock = startTurn(this.clock, this.turn, this.now(), this.moves.length);
    this.emit();
    if (!this.isUserTurn) void this.runOpponent();
  }

  tick(): void {
    if (this.over) return;
    const f = flaggedAt(this.clock, this.now());
    if (f) this.finish(timeoutResult(this.chess.fen(), f));
    else if (this.clock.timed) for (const l of this.tickListeners) l();
  }

  private async runOpponent(): Promise<void> {
    this.opponentThinking = true;
    const signal = this.abort.signal;
    const oppColor: Color = this.opts.userColor === 'w' ? 'b' : 'w';
    try {
      await this.opponentReady;
      if (signal.aborted || this.over) return;
      const mv = await this.opts.opponent.pickMove({
        startFen: this.startFen,
        fen: this.chess.fen(),
        history: this.moves,
        myClockMs: this.clock.untimedGame ? null : this.remaining(oppColor),
        theirClockMs: this.clock.untimedGame ? null : this.remaining(this.opts.userColor),
        incMs: this.clock.incMs,
        tc: this.opts.tc,
        signal,
      });
      if (signal.aborted || this.over) return;
      this.opponentThinking = false;
      this.lastReason = mv.reason ?? '';
      if (!this.applyMove(uciToMove(mv.uci), false)) {
        // Should never happen; fail safe rather than hang the game.
        console.error('opponent produced illegal move', mv.uci, this.chess.fen());
        const legal = this.chess.moves({ verbose: true })[0];
        if (legal) this.applyMove({ from: legal.from, to: legal.to, promotion: legal.promotion }, false);
      }
    } catch (e) {
      if (signal.aborted || this.over) return;
      console.error('opponent failed', e);
      this.opponentThinking = false;
      const legal = this.chess.moves({ verbose: true })[0];
      if (legal) this.applyMove({ from: legal.from, to: legal.to, promotion: legal.promotion }, false);
    }
  }

  /** Try a user move. Returns false if illegal or not the user's turn. */
  userMove(from: string, to: string, promotion?: string): boolean {
    if (!this.isUserTurn) return false;
    return this.applyMove(promotion ? { from, to, promotion } : { from, to }, true);
  }

  setPremove(p: { from: string; to: string; promotion?: string } | null): void {
    this.premove = p;
    this.emit();
  }

  private applyMove(m: { from: string; to: string; promotion?: string }, byUser: boolean): boolean {
    if (this.over || this.clock.running !== this.turn) return false;
    const now = this.now();
    // Flag check first: a move made after the flag fell doesn't count.
    const f = flaggedAt(this.clock, now);
    if (f) {
      this.finish(timeoutResult(this.chess.fen(), f));
      return false;
    }
    let played;
    try {
      played = this.chess.move(m);
    } catch {
      return false;
    }
    const { clock, spentMs, clockAfterMs } = completeMove(this.clock, now);
    this.clock = clock;
    const rec: MoveRecord = { san: played.san, uci: played.lan, color: played.color, fen: this.chess.fen(), timeSpentMs: spentMs, clockAfterMs };
    this.moves.push(rec);
    this.opts.onMove?.(rec, { capture: played.isCapture(), check: this.chess.inCheck(), byUser });
    const end = detectBoardEnd(this.chess);
    if (end) {
      this.finish(end);
      return true;
    }
    this.beginTurn();
    if (!byUser && this.premove) {
      const p = this.premove;
      this.premove = null;
      // Execute premove on next tick so the UI shows the opponent move first.
      queueMicrotask(() => {
        if (!this.userMove(p.from, p.to, p.promotion ?? (this.isPromotion(p.from, p.to) ? 'q' : undefined))) this.emit();
      });
    }
    return true;
  }

  isPromotion(from: string, to: string): boolean {
    const piece = this.chess.get(from as never);
    if (!piece || piece.type !== 'p') return false;
    return (piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1');
  }

  resign(): void {
    if (!this.over) this.finish(resignResult(this.opts.userColor));
  }

  /** Abandon without recording (e.g. navigating away before any move). */
  dispose(): void {
    this.abort.abort();
    if (this.tickTimer) clearInterval(this.tickTimer);
  }

  private finish(end: GameOver): void {
    if (this.over) return;
    this.over = end;
    this.clock = stopClock(this.clock, this.now());
    this.abort.abort();
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.premove = null;
    this.emit();
    this.opts.onEnd?.(this.toRecord());
  }

  toRecord(): Omit<GameRecord, 'id'> {
    const userInfo = this.opts.user;
    const opp = this.opts.opponent.info;
    const white = this.opts.userColor === 'w' ? userInfo : opp;
    const black = this.opts.userColor === 'w' ? opp : userInfo;
    const rec: Omit<GameRecord, 'id' | 'pgn'> = {
      uuid: this.uuid,
      createdAt: this.createdAt,
      endedAt: Date.now(),
      white,
      black,
      userColor: this.opts.userColor,
      tcId: this.opts.tc.id,
      category: this.opts.tc.category,
      baseSec: this.opts.tc.base,
      incSec: this.opts.tc.inc,
      startFen: this.startFen,
      moves: this.moves,
      result: this.over?.result ?? '*',
      termination: this.over?.termination ?? 'abandoned',
      mode: this.opts.mode,
      analysisStatus: 'none',
    };
    if (opp.kind === 'bot') rec.botId = opp.botId;
    if (this.opts.matchId) rec.matchId = this.opts.matchId;
    if (this.opts.rungIndex !== undefined) rec.rungIndex = this.opts.rungIndex;
    return { ...rec, pgn: buildPgn(rec) };
  }
}
