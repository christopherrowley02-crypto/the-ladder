import { createRequire } from 'node:module';
import { EngineClient, type EngineTransport } from './EngineClient';

/**
 * Node.js transport (scripts and integration tests) using the same lite engine as the browser.
 * Note: the Emscripten build can only be instantiated once per process.
 */
export function createNodeTransport(): EngineTransport {
  const require = createRequire(import.meta.url);
  const enginePath = require.resolve('stockfish/bin/stockfish-19-lite-single.js');
  // The Emscripten module factory returns an object with processCommand + listener.
  const factory = require(enginePath) as () => {
    processCommand: (cmd: string) => void;
    listener: (line: string) => void;
    terminate?: () => void;
  };
  const eng = factory();
  let listener: (line: string) => void = () => {};
  eng.listener = (line: string) => {
    for (const l of String(line).split('\n')) listener(l);
  };
  return {
    send: (cmd) => eng.processCommand(cmd),
    setListener: (cb) => {
      listener = cb;
    },
    terminate: () => eng.terminate?.(),
  };
}

export async function createNodeEngine(options: Record<string, string | number | boolean> = { Hash: 16 }): Promise<EngineClient> {
  const client = new EngineClient(createNodeTransport());
  await client.init(options);
  return client;
}
