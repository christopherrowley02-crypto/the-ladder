import type { GameRecord } from './types';

const TERMINATION_TEXT: Record<GameRecord['termination'], string> = {
  checkmate: 'Normal',
  resignation: 'Normal',
  stalemate: 'Normal',
  repetition: 'Normal',
  'fifty-move': 'Normal',
  insufficient: 'Normal',
  agreement: 'Normal',
  timeout: 'Time forfeit',
  'timeout-vs-insufficient': 'Time forfeit',
  abandoned: 'Abandoned',
};

function clk(ms: number): string {
  const totalTenths = Math.max(0, Math.round(ms / 100));
  const h = Math.floor(totalTenths / 36000);
  const m = Math.floor((totalTenths % 36000) / 600);
  const s = Math.floor((totalTenths % 600) / 10);
  const t = totalTenths % 10;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${t ? '.' + t : ''}`;
}

function pgnDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Build a PGN with `[%clk]` comments (Lichess/Chess.com compatible). */
export function buildPgn(g: Omit<GameRecord, 'pgn' | 'id'>, extraHeaders: Record<string, string> = {}): string {
  const headers: Array<[string, string]> = [
    ['Event', g.mode === 'ladder' ? 'The Ladder' : g.mode === 'free' ? 'Free game' : 'Engine game'],
    ['Site', 'The Ladder (local)'],
    ['Date', pgnDate(g.createdAt)],
    ['Round', '-'],
    ['White', g.white.name],
    ['Black', g.black.name],
    ['Result', g.result],
  ];
  if (g.white.kind === 'bot') headers.push(['WhiteElo', String(Math.round(g.white.rating))]);
  if (g.black.kind === 'bot') headers.push(['BlackElo', String(Math.round(g.black.rating))]);
  headers.push(['TimeControl', g.baseSec === 0 ? '-' : `${g.baseSec}+${g.incSec}`]);
  headers.push(['Termination', TERMINATION_TEXT[g.termination]]);
  if (g.startFen !== START) {
    headers.push(['SetUp', '1']);
    headers.push(['FEN', g.startFen]);
  }
  for (const [k, v] of Object.entries(extraHeaders)) headers.push([k, v]);

  const startsBlack = g.startFen.split(' ')[1] === 'b';
  const startMoveNo = Number(g.startFen.split(' ')[5] ?? 1);
  const parts: string[] = [];
  g.moves.forEach((m, i) => {
    const plyFromStart = i + (startsBlack ? 1 : 0);
    const moveNo = startMoveNo + Math.floor(plyFromStart / 2);
    if (m.color === 'w') parts.push(`${moveNo}.`);
    else if (i === 0) parts.push(`${moveNo}...`);
    parts.push(m.san);
    if (m.clockAfterMs !== null) parts.push(`{ [%clk ${clk(m.clockAfterMs)}] }`);
  });
  parts.push(g.result);

  const lines: string[] = [];
  let cur = '';
  for (const p of parts) {
    if (cur.length + p.length + 1 > 80) {
      lines.push(cur);
      cur = p;
    } else cur = cur ? `${cur} ${p}` : p;
  }
  if (cur) lines.push(cur);
  const esc = (v: string) => v.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return headers.map(([k, v]) => `[${k} "${esc(v)}"]`).join('\n') + '\n\n' + lines.join('\n') + '\n';
}
