import { EngineClient, type EngineTransport } from './EngineClient';

/**
 * Runs Stockfish (lite NNUE, single-threaded WASM) in a dedicated Web Worker.
 * The engine script *is* the worker, so the UI thread only exchanges text lines.
 */
export function createWorkerTransport(): EngineTransport {
  const url = new URL(`${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`, window.location.href);
  const worker = new Worker(url);
  let listener: (line: string) => void = () => {};
  worker.onmessage = (e: MessageEvent) => {
    const data = typeof e.data === 'string' ? e.data : String(e.data);
    for (const line of data.split('\n')) listener(line);
  };
  worker.onerror = (e) => console.error('[engine worker]', e.message);
  return {
    send: (cmd) => worker.postMessage(cmd),
    setListener: (cb) => {
      listener = cb;
    },
    terminate: () => worker.terminate(),
  };
}

let playEngine: EngineClient | null = null;
let analysisEngine: EngineClient | null = null;

/** Engine used for the bot's moves during play. */
export function getPlayEngine(): EngineClient {
  if (!playEngine) {
    playEngine = new EngineClient(createWorkerTransport());
    void playEngine.init({ Hash: 16 });
  }
  return playEngine;
}

/** Separate engine for background post-game analysis, so analysis never delays the bot. */
export function getAnalysisEngine(): EngineClient {
  if (!analysisEngine) {
    analysisEngine = new EngineClient(createWorkerTransport());
    void analysisEngine.init({ Hash: 32 });
  }
  return analysisEngine;
}
