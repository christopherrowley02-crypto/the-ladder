import { db } from '../db/db';
import { getAnalysisEngine } from '../engine/browserTransport';
import { analyzeGame, ANALYSIS_VERSION, type GameAnalysis } from './analyzeGame';
import { positionCp, type PositionEval } from './engineEval';
import { winPercent } from '../core/winprob';
import type { AnalysisPreset, StoredAnalysis } from './types';
import { refineCritical } from './deep';

export interface QueueSnapshot {
  current: { gameId: number; done: number; total: number; whiteWin: number[]; pass: AnalysisPreset } | null;
  pending: number[];
}

type Listener = () => void;

/**
 * Background analysis queue (one game at a time, separate engine worker).
 * Every game is analysed with the canonical STANDARD pass (PLAN R6). The preset adds:
 *   fast → a quick low-budget pass first so results appear sooner;
 *   deep → a deeper re-check of the critical moments afterwards.
 * Persisted via games.analysisStatus, so it resumes after a reload.
 */
class AnalysisQueue {
  private pending: number[] = [];
  private current: QueueSnapshot['current'] = null;
  private running = false;
  private listeners = new Set<Listener>();
  private snapshot: QueueSnapshot = { current: null, pending: [] };
  preset: AnalysisPreset = 'standard';

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getSnapshot = () => this.snapshot;

  private emit() {
    this.snapshot = { current: this.current ? { ...this.current } : null, pending: [...this.pending] };
    for (const l of this.listeners) l();
  }

  async enqueue(gameId: number): Promise<void> {
    if (this.pending.includes(gameId) || this.current?.gameId === gameId) return;
    await db.games.update(gameId, { analysisStatus: 'queued' });
    this.pending.push(gameId);
    this.emit();
    void this.pump();
  }

  /** Re-queue anything left unfinished (e.g. the tab was closed mid-analysis). */
  async resume(): Promise<void> {
    const games = await db.games.where('analysisStatus').anyOf('queued', 'running', 'none').toArray();
    for (const g of games.sort((a, b) => a.createdAt - b.createdAt)) if (g.id !== undefined) await this.enqueue(g.id);
  }

  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (this.pending.length) {
        const id = this.pending.shift()!;
        await this.analyseOne(id);
      }
    } finally {
      this.running = false;
      this.current = null;
      this.emit();
    }
  }

  private async analyseOne(id: number): Promise<void> {
    const game = await db.games.get(id);
    if (!game) return;
    await db.games.update(id, { analysisStatus: 'running' });
    const engine = getAnalysisEngine();
    const passes: AnalysisPreset[] = this.preset === 'fast' ? ['fast', 'standard'] : ['standard'];
    try {
      let last: GameAnalysis | null = null;
      for (const pass of passes) {
        this.current = { gameId: id, done: 0, total: game.moves.length + 1, whiteWin: [], pass };
        this.emit();
        last = await analyzeGame(engine, game, {
          preset: pass,
          onProgress: (done, total, partial) => {
            this.current = { gameId: id, done, total, whiteWin: partialWhiteWin(partial, game.startFen), pass };
            this.emit();
          },
        });
        await save(id, last);
      }
      if (this.preset === 'deep' && last) {
        this.current = { gameId: id, done: 0, total: last.critical.length, whiteWin: last.whiteWin, pass: 'deep' };
        this.emit();
        const refined = await refineCritical(engine, game, last, (d) => {
          if (this.current) this.current = { ...this.current, done: d };
          this.emit();
        });
        await save(id, refined);
      }
      await db.games.update(id, { analysisStatus: 'done' });
    } catch (e) {
      console.error('analysis failed', e);
      await db.games.update(id, { analysisStatus: 'error' });
    }
  }
}

function partialWhiteWin(evals: PositionEval[], startFen: string): number[] {
  const firstWhite = startFen.split(' ')[1] !== 'b';
  return evals.map((p, i) => {
    const cp = positionCp(p);
    return winPercent((i % 2 === 0) === firstWhite ? cp : -cp);
  });
}

async function save(gameId: number, a: GameAnalysis): Promise<void> {
  const rec: StoredAnalysis = { gameId, version: ANALYSIS_VERSION, preset: a.preset, createdAt: Date.now(), data: a };
  await db.analyses.put(rec);
}

export const analysisQueue = new AnalysisQueue();

export async function getAnalysis(gameId: number): Promise<GameAnalysis | null> {
  const r = await db.analyses.get(gameId);
  return r ? (r.data as GameAnalysis) : null;
}
