/** Parsing of Stockfish UCI output lines. Pure functions, unit-tested. */

export type Score = { type: 'cp'; value: number } | { type: 'mate'; value: number };

export interface InfoLine {
  depth: number;
  seldepth?: number;
  multipv: number;
  score: Score;
  bound?: 'lower' | 'upper';
  nodes: number;
  nps?: number;
  timeMs?: number;
  pv: string[];
}

/** Parse an `info ... score ... pv ...` line. Returns null for lines without a score+pv. */
export function parseInfo(line: string): InfoLine | null {
  if (!line.startsWith('info ')) return null;
  const tok = line.split(/\s+/);
  let depth = 0;
  let seldepth: number | undefined;
  let multipv = 1;
  let score: Score | null = null;
  let bound: 'lower' | 'upper' | undefined;
  let nodes = 0;
  let nps: number | undefined;
  let timeMs: number | undefined;
  let pv: string[] = [];
  for (let i = 1; i < tok.length; i++) {
    const t = tok[i];
    switch (t) {
      case 'depth':
        depth = Number(tok[++i]);
        break;
      case 'seldepth':
        seldepth = Number(tok[++i]);
        break;
      case 'multipv':
        multipv = Number(tok[++i]);
        break;
      case 'score': {
        const kind = tok[++i];
        const v = Number(tok[++i]);
        if (kind === 'cp') score = { type: 'cp', value: v };
        else if (kind === 'mate') score = { type: 'mate', value: v };
        const maybeBound = tok[i + 1];
        if (maybeBound === 'lowerbound') {
          bound = 'lower';
          i++;
        } else if (maybeBound === 'upperbound') {
          bound = 'upper';
          i++;
        }
        break;
      }
      case 'nodes':
        nodes = Number(tok[++i]);
        break;
      case 'nps':
        nps = Number(tok[++i]);
        break;
      case 'time':
        timeMs = Number(tok[++i]);
        break;
      case 'pv':
        pv = tok.slice(i + 1).filter(Boolean);
        i = tok.length;
        break;
      case 'string':
        return null;
      default:
        break;
    }
  }
  if (!score || pv.length === 0) return null;
  const out: InfoLine = { depth, multipv, score, nodes, pv };
  if (seldepth !== undefined) out.seldepth = seldepth;
  if (bound) out.bound = bound;
  if (nps !== undefined) out.nps = nps;
  if (timeMs !== undefined) out.timeMs = timeMs;
  return out;
}

export function parseBestMove(line: string): { bestmove: string; ponder?: string } | null {
  const m = /^bestmove (\S+)(?: ponder (\S+))?/.exec(line);
  if (!m || !m[1]) return null;
  return m[2] ? { bestmove: m[1], ponder: m[2] } : { bestmove: m[1] };
}

/**
 * Convert a score to centipawns for win% math. Mate scores map to ±(10000 - plies)
 * so that faster mates rank higher; win% saturates long before this anyway.
 */
export function scoreToCp(s: Score): number {
  if (s.type === 'cp') return s.value;
  if (s.value === 0) return -10000; // side to move is mated
  const sign = s.value > 0 ? 1 : -1;
  return sign * (10000 - Math.abs(s.value) * 10);
}

/** Negate a score (switch point of view). */
export function negateScore(s: Score): Score {
  return s.type === 'cp' ? { type: 'cp', value: -s.value } : { type: 'mate', value: -s.value };
}
