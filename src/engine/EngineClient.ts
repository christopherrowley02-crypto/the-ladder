import { parseBestMove, parseInfo, type InfoLine } from './uci';

/** Minimal line-based transport: a browser Worker or the Node build of Stockfish. */
export interface EngineTransport {
  send(cmd: string): void;
  setListener(cb: (line: string) => void): void;
  terminate(): void;
}

export interface SearchRequest {
  fen: string;
  /** UCI moves to apply after `fen`. */
  moves?: string[];
  nodes?: number;
  depth?: number;
  movetime?: number;
  multipv?: number;
  /** Restrict the root search to these UCI moves. */
  searchmoves?: string[];
  /** Extra UCI options for this search (sent only when they change). */
  options?: Record<string, string | number | boolean>;
  /** Called with each new principal-variation snapshot (for live eval bars). */
  onInfo?: (lines: InfoLine[]) => void;
}

export interface SearchResult {
  bestmove: string;
  ponder?: string;
  /** Best line per MultiPV index, sorted by multipv (1 = best). */
  lines: InfoLine[];
  nodes: number;
  depth: number;
  elapsedMs: number;
}

export class EngineAbortError extends Error {
  constructor() {
    super('engine search aborted');
    this.name = 'EngineAbortError';
  }
}

interface Job {
  run: () => Promise<void>;
  reject: (e: unknown) => void;
}

/**
 * Async UCI client. Commands are serialised through a job queue so that a new `go`
 * is never sent before the previous `bestmove` arrives. Options are cached so
 * `setoption` is only sent when a value changes.
 */
export class EngineClient {
  private transport: EngineTransport;
  private waiters: Array<{ match: (line: string) => boolean; resolve: (line: string) => void }> = [];
  private lineHandlers = new Set<(line: string) => void>();
  private queue: Job[] = [];
  private running = false;
  private optionCache = new Map<string, string>();
  private initPromise: Promise<void> | null = null;
  private currentAbort: (() => void) | null = null;
  private generation = 0;
  name = 'engine';

  constructor(transport: EngineTransport) {
    this.transport = transport;
    transport.setListener((line) => this.onLine(line));
  }

  private onLine(raw: string): void {
    const line = raw.trim();
    if (!line) return;
    for (const h of this.lineHandlers) h(line);
    const idx = this.waiters.findIndex((w) => w.match(line));
    if (idx >= 0) {
      const [w] = this.waiters.splice(idx, 1);
      w?.resolve(line);
    }
    if (line.startsWith('id name ')) this.name = line.slice(8);
  }

  private waitFor(match: (line: string) => boolean): Promise<string> {
    return new Promise((resolve) => this.waiters.push({ match, resolve }));
  }

  init(options: Record<string, string | number | boolean> = {}): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = (async () => {
        const ok = this.waitFor((l) => l === 'uciok');
        this.transport.send('uci');
        await ok;
        for (const [k, v] of Object.entries(options)) this.sendOption(k, v);
        await this.isReady();
      })();
    }
    return this.initPromise;
  }

  private sendOption(name: string, value: string | number | boolean): void {
    const v = String(value);
    if (this.optionCache.get(name) === v) return;
    this.optionCache.set(name, v);
    this.transport.send(`setoption name ${name} value ${v}`);
  }

  private async isReady(): Promise<void> {
    const r = this.waitFor((l) => l === 'readyok');
    this.transport.send('isready');
    await r;
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push({
        run: async () => {
          try {
            resolve(await fn());
          } catch (e) {
            reject(e);
          }
        },
        reject,
      });
      void this.pump();
    });
  }

  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) {
        const job = this.queue.shift()!;
        await job.run();
      }
    } finally {
      this.running = false;
    }
  }

  /** Start a new game: clears hash so searches are reproducible. */
  newGame(): Promise<void> {
    return this.enqueue(async () => {
      await this.init();
      this.transport.send('ucinewgame');
      await this.isReady();
    });
  }

  search(req: SearchRequest): Promise<SearchResult> {
    const gen = this.generation;
    return this.enqueue(async () => {
      if (gen !== this.generation) throw new EngineAbortError();
      await this.init();
      if (req.options) for (const [k, v] of Object.entries(req.options)) this.sendOption(k, v);
      this.sendOption('MultiPV', req.multipv ?? 1);
      const pos = `position fen ${req.fen}` + (req.moves?.length ? ` moves ${req.moves.join(' ')}` : '');
      this.transport.send(pos);

      let go = 'go';
      if (req.depth !== undefined) go += ` depth ${req.depth}`;
      if (req.nodes !== undefined) go += ` nodes ${req.nodes}`;
      if (req.movetime !== undefined) go += ` movetime ${req.movetime}`;
      if (req.depth === undefined && req.nodes === undefined && req.movetime === undefined) go += ' depth 12';
      if (req.searchmoves?.length) go += ` searchmoves ${req.searchmoves.join(' ')}`;

      const byPv = new Map<number, InfoLine>();
      let aborted = false;
      const handler = (line: string) => {
        const info = parseInfo(line);
        if (!info) return;
        const prev = byPv.get(info.multipv);
        // Keep the deepest line per multipv slot, never replacing an exact score with a bound.
        if (!prev || (info.depth >= prev.depth && (!info.bound || prev.bound))) {
          byPv.set(info.multipv, info);
          req.onInfo?.(sortedLines(byPv));
        }
      };
      this.lineHandlers.add(handler);
      const t0 = Date.now();
      const done = this.waitFor((l) => l.startsWith('bestmove'));
      this.currentAbort = () => {
        aborted = true;
        this.transport.send('stop');
      };
      this.transport.send(go);
      const bestLine = await done;
      this.currentAbort = null;
      this.lineHandlers.delete(handler);
      if (aborted) throw new EngineAbortError();
      const bm = parseBestMove(bestLine);
      const lines = sortedLines(byPv);
      const top = lines[0];
      const result: SearchResult = {
        bestmove: bm?.bestmove ?? '(none)',
        lines,
        nodes: Math.max(0, ...lines.map((l) => l.nodes)),
        depth: top?.depth ?? 0,
        elapsedMs: Date.now() - t0,
      };
      if (bm?.ponder) result.ponder = bm.ponder;
      return result;
    });
  }

  /** Abort the running search and every queued search. Pending promises reject with EngineAbortError. */
  cancelAll(): void {
    this.generation++;
    const pending = this.queue.splice(0);
    for (const j of pending) j.reject(new EngineAbortError());
    this.currentAbort?.();
  }

  terminate(): void {
    this.cancelAll();
    this.transport.terminate();
  }
}

function sortedLines(m: Map<number, InfoLine>): InfoLine[] {
  return [...m.values()].sort((a, b) => a.multipv - b.multipv);
}
