import type { GameRecord } from '../game/types';
import { userScore } from '../game/types';
import type { GameAnalysis } from '../analysis/analyzeGame';
import { ERROR_CLASSES, CELEBRATED_CLASSES } from '../analysis/classify';
import type { PatternId } from '../analysis/patterns';
import { PATTERN_INFO } from '../analysis/patterns/info';
import { ROSTER } from '../bots/roster';
import type { PersonalityId } from '../bots/personalities';
import type { Phase } from '../analysis/phases';
import type { TcCategory } from '../core/timeControl';
import { lowTimeThreshold } from '../analysis/timeReport';

/** Minimum sample before we draw conclusions about you (spec §3). */
export const MIN_GAMES = 5;

export interface WDL {
  n: number;
  w: number;
  d: number;
  l: number;
  /** Score in % (draws = ½). */
  score: number;
  acc: number | null;
  accN: number;
}

export interface OpeningRow extends WDL {
  family: string;
  eco: string;
  lines: Array<{ name: string; n: number; score: number }>;
}

export interface GameEntry {
  game: GameRecord;
  a: GameAnalysis | null;
  score: number;
  acc: number | null;
  personality: PersonalityId | null;
}

export interface ProfileStats {
  entries: GameEntry[];
  total: number;
  analysed: number;
  results: {
    overall: WDL;
    byColor: Record<'w' | 'b', WDL>;
    byCategory: Partial<Record<TcCategory, WDL>>;
    byPersonality: Partial<Record<PersonalityId, WDL>>;
    byLength: Record<'short' | 'medium' | 'long', WDL>;
    bySharpness: Record<'sharp' | 'quiet', WDL>;
  };
  openings: { w: OpeningRow[]; b: OpeningRow[] };
  accuracy: {
    series: Array<{ gameId: number; date: number; acc: number; opening?: number; middlegame?: number; endgame?: number }>;
    avg: number | null;
    rolling: { last10: number | null; last25: number | null; last50: number | null };
    phase: Record<Phase, { acc: number | null; moves: number; games: number }>;
  };
  style: {
    games: number;
    checksPerGame: number;
    capturesPerMove: number;
    sacrificesPerGame: number;
    pawnStormsPerGame: number;
    queenTradeGames: number;
    castledGames: number;
    avgCastleMove: number | null;
    kingside: number;
    queenside: number;
    creativePerGame: number;
    celebratedGames: number;
    sharpShare: number;
  };
  time: Partial<Record<TcCategory, { games: number; avgMoveSec: number; avgGameMin: number; phaseSec: Partial<Record<Phase, number>>; troubleGames: number; fastAcc: number | null; slowAcc: number | null; fastN: number; slowN: number }>>;
  patterns: Partial<Record<PatternId, { games: number; pct: number }>>;
  errorsPerGame: { blunders: number; mistakes: number; inaccuracies: number } | null;
}

function wdl(entries: GameEntry[]): WDL {
  const n = entries.length;
  const w = entries.filter((e) => e.score === 1).length;
  const d = entries.filter((e) => e.score === 0.5).length;
  const accs = entries.map((e) => e.acc).filter((x): x is number => x !== null);
  return { n, w, d, l: n - w - d, score: n ? (100 * (w + d / 2)) / n : 0, acc: accs.length ? accs.reduce((a, b) => a + b, 0) / accs.length : null, accN: accs.length };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function personalityOf(g: GameRecord): PersonalityId | null {
  return ROSTER.find((b) => b.id === g.botId)?.personality ?? null;
}

/** Tactical density: checks + captures per move (both sides). ≥ 0.33 counts as a sharp game. */
export function sharpness(a: GameAnalysis): number {
  if (!a.moves.length) return 0;
  return a.moves.filter((m) => (m.flags ?? '').includes('+') || (m.flags ?? '').includes('x')).length / a.moves.length;
}

export function computeStats(games: GameRecord[], analyses: Map<number, GameAnalysis>): ProfileStats {
  const entries: GameEntry[] = [...games]
    .filter((g) => g.result !== '*')
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((g) => {
      const a = g.id !== undefined ? (analyses.get(g.id) ?? null) : null;
      return { game: g, a, score: userScore(g), acc: a?.accuracy[g.userColor] ?? null, personality: personalityOf(g) };
    });
  const analysed = entries.filter((e) => e.a);

  // ---- Results ----
  const byCategory: ProfileStats['results']['byCategory'] = {};
  for (const cat of ['bullet', 'blitz', 'rapid', 'untimed'] as const) {
    const es = entries.filter((e) => e.game.category === cat);
    if (es.length) byCategory[cat] = wdl(es);
  }
  const byPersonality: ProfileStats['results']['byPersonality'] = {};
  for (const e of entries) if (e.personality) byPersonality[e.personality] = undefined as never;
  for (const p of Object.keys(byPersonality) as PersonalityId[]) byPersonality[p] = wdl(entries.filter((e) => e.personality === p));
  const len = (e: GameEntry) => Math.ceil(e.game.moves.length / 2);
  const sharpE = analysed.filter((e) => sharpness(e.a!) >= 0.33);
  const quietE = analysed.filter((e) => sharpness(e.a!) < 0.33);

  // ---- Openings ----
  const openings = { w: [] as OpeningRow[], b: [] as OpeningRow[] };
  for (const color of ['w', 'b'] as const) {
    const byFam = new Map<string, GameEntry[]>();
    for (const e of analysed) {
      if (e.game.userColor !== color || !e.a!.opening) continue;
      const fam = e.a!.opening.family;
      byFam.set(fam, [...(byFam.get(fam) ?? []), e]);
    }
    openings[color] = [...byFam.entries()]
      .map(([family, es]) => {
        const lines = new Map<string, GameEntry[]>();
        for (const e of es) lines.set(e.a!.opening!.name, [...(lines.get(e.a!.opening!.name) ?? []), e]);
        return {
          family,
          eco: es[0]!.a!.opening!.eco,
          ...wdl(es),
          lines: [...lines.entries()].map(([name, ls]) => ({ name, n: ls.length, score: wdl(ls).score })).sort((a, b) => b.n - a.n),
        };
      })
      .sort((a, b) => b.n - a.n);
  }

  // ---- Accuracy ----
  const series = analysed
    .filter((e) => e.acc !== null)
    .map((e) => {
      const q = e.a!.quality[e.game.userColor];
      const row: ProfileStats['accuracy']['series'][number] = { gameId: e.game.id!, date: e.game.createdAt, acc: e.acc! };
      for (const p of ['opening', 'middlegame', 'endgame'] as const) {
        const v = q?.phaseAccuracy[p];
        if (v && v.n >= 3) row[p] = v.acc;
      }
      return row;
    });
  const lastN = (n: number) => (series.length >= Math.min(n, MIN_GAMES) ? mean(series.slice(-n).map((s) => s.acc)) : null);
  const phase = {} as ProfileStats['accuracy']['phase'];
  for (const p of ['opening', 'middlegame', 'endgame'] as const) {
    let sum = 0;
    let moves = 0;
    let gamesN = 0;
    for (const e of analysed) {
      const v = e.a!.quality[e.game.userColor]?.phaseAccuracy[p];
      if (!v) continue;
      sum += v.acc * v.n;
      moves += v.n;
      gamesN++;
    }
    phase[p] = { acc: moves ? sum / moves : null, moves, games: gamesN };
  }

  // ---- Style ----
  let checks = 0;
  let captures = 0;
  let userMovesN = 0;
  let sacs = 0;
  let storms = 0;
  let qTrades = 0;
  let castled = 0;
  let kingside = 0;
  let queenside = 0;
  const castleMoves: number[] = [];
  let creative = 0;
  let celebratedGames = 0;
  for (const e of analysed) {
    const mine = e.a!.moves.filter((m) => m.color === e.game.userColor);
    userMovesN += mine.length;
    let castledHere = false;
    let celebratedHere = false;
    for (const m of mine) {
      const f = m.flags ?? '';
      if (f.includes('+')) checks++;
      if (f.includes('x')) captures++;
      if (f.includes('S') && m.loss < 5) sacs++;
      if (f.includes('P')) storms++;
      if (f.includes('O') || f.includes('o')) {
        castledHere = true;
        castleMoves.push(Math.floor(m.ply / 2) + 1);
        if (f.includes('O')) kingside++;
        else queenside++;
      }
      if (CELEBRATED_CLASSES.includes(m.cls)) {
        creative++;
        celebratedHere = true;
      }
    }
    if (e.a!.moves.some((m) => (m.flags ?? '').includes('Q'))) qTrades++;
    if (castledHere) castled++;
    if (celebratedHere) celebratedGames++;
  }
  const nA = Math.max(1, analysed.length);

  // ---- Time habits ----
  const time: ProfileStats['time'] = {};
  for (const cat of ['bullet', 'blitz', 'rapid'] as const) {
    const es = entries.filter((e) => e.game.category === cat);
    if (!es.length) continue;
    const moveSecs: number[] = [];
    const gameMins: number[] = [];
    const phaseSum: Partial<Record<Phase, number[]>> = {};
    let trouble = 0;
    const fastAccs: number[] = [];
    const slowAccs: number[] = [];
    for (const e of es) {
      const mine = e.game.moves.filter((m, i) => m.color === e.game.userColor && i >= 2);
      if (!mine.length) continue;
      const secs = mine.map((m) => m.timeSpentMs / 1000);
      moveSecs.push(...secs);
      gameMins.push(secs.reduce((a, b) => a + b, 0) / 60);
      const low = lowTimeThreshold(e.game.baseSec * 1000);
      if (mine.filter((m) => (m.clockAfterMs ?? Infinity) + m.timeSpentMs < low).length >= 3) trouble++;
      if (e.a) {
        const med = [...secs].sort((a, b) => a - b)[Math.floor(secs.length / 2)]!;
        for (const m of e.a.moves) {
          if (m.color !== e.game.userColor || m.ply < 2) continue;
          (phaseSum[m.phase] ??= []).push(m.timeSpentMs / 1000);
          const s = m.timeSpentMs / 1000;
          if (s < med * 0.5) fastAccs.push(m.accuracy);
          else if (s > med * 1.5) slowAccs.push(m.accuracy);
        }
      }
    }
    const phaseSec: Partial<Record<Phase, number>> = {};
    for (const [k, v] of Object.entries(phaseSum)) phaseSec[k as Phase] = mean(v)!;
    time[cat] = {
      games: es.length,
      avgMoveSec: mean(moveSecs) ?? 0,
      avgGameMin: mean(gameMins) ?? 0,
      phaseSec,
      troubleGames: trouble,
      fastAcc: mean(fastAccs),
      slowAcc: mean(slowAccs),
      fastN: fastAccs.length,
      slowN: slowAccs.length,
    };
  }

  // ---- Patterns ----
  const patterns: ProfileStats['patterns'] = {};
  for (const id of Object.keys(PATTERN_INFO) as PatternId[]) {
    const n = analysed.filter((e) => e.a!.patterns.some((p) => p.id === id && p.color === e.game.userColor)).length;
    if (n) patterns[id] = { games: n, pct: (100 * n) / nA };
  }
  const errs = analysed.map((e) => e.a!.moves.filter((m) => m.color === e.game.userColor));
  const errorsPerGame = analysed.length
    ? {
        blunders: errs.reduce((s, ms) => s + ms.filter((m) => m.cls === 'blunder' || m.cls === 'missedWin').length, 0) / analysed.length,
        mistakes: errs.reduce((s, ms) => s + ms.filter((m) => m.cls === 'mistake').length, 0) / analysed.length,
        inaccuracies: errs.reduce((s, ms) => s + ms.filter((m) => m.cls === 'inaccuracy').length, 0) / analysed.length,
      }
    : null;
  void ERROR_CLASSES;

  return {
    entries,
    total: entries.length,
    analysed: analysed.length,
    results: {
      overall: wdl(entries),
      byColor: { w: wdl(entries.filter((e) => e.game.userColor === 'w')), b: wdl(entries.filter((e) => e.game.userColor === 'b')) },
      byCategory,
      byPersonality,
      byLength: { short: wdl(entries.filter((e) => len(e) < 30)), medium: wdl(entries.filter((e) => len(e) >= 30 && len(e) <= 50)), long: wdl(entries.filter((e) => len(e) > 50)) },
      bySharpness: { sharp: wdl(sharpE), quiet: wdl(quietE) },
    },
    openings,
    accuracy: { series, avg: mean(series.map((s) => s.acc)), rolling: { last10: lastN(10), last25: lastN(25), last50: lastN(50) }, phase },
    style: {
      games: analysed.length,
      checksPerGame: checks / nA,
      capturesPerMove: userMovesN ? captures / userMovesN : 0,
      sacrificesPerGame: sacs / nA,
      pawnStormsPerGame: storms / nA,
      queenTradeGames: qTrades,
      castledGames: castled,
      avgCastleMove: mean(castleMoves),
      kingside,
      queenside,
      creativePerGame: creative / nA,
      celebratedGames,
      sharpShare: analysed.length ? sharpE.length / analysed.length : 0,
    },
    time,
    patterns,
    errorsPerGame,
  };
}
