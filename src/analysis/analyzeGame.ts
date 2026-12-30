import { Chess, type Square } from 'chess.js';
import type { EngineClient } from '../engine/EngineClient';
import type { GameRecord } from '../game/types';
import { moveAccuracy, gameAccuracy } from '../core/winprob';
import { ANALYSIS_BUDGET, evaluateGame, moveEvals, positionCp, shallowBestMoves, type MoveEval, type PositionEval } from './engineEval';
import { computePhases, type Phase } from './phases';
import { identifyOpening, loadOpenings, type OpeningInfo } from './openings';
import { classify, type MoveClass } from './classify';
import { moveFeatures, type MoveFeatures } from '../bots/features';
import { exchangeGain } from '../core/see';
import { sideQuality, type SideQuality } from './quality';
import { timeReport, type TimeReport } from './timeReport';
import { explainMoment, gameStory } from './story';
import type { AnalysisPreset } from './types';
import { winPercent } from '../core/winprob';
import { detectPatterns, type PatternHit } from './patterns';

export const ANALYSIS_VERSION = 1;

export interface MoveAnalysis {
  ply: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  fenBefore: string;
  cls: MoveClass;
  loss: number;
  accuracy: number;
  winBefore: number;
  winAfter: number;
  /** Mover-POV centipawns after the move. */
  cpAfter: number;
  bestUci: string;
  bestSan: string;
  /** Best line in SAN (up to 6 plies). */
  bestLine: string[];
  /** Opponent's best reply line after the played move (SAN, up to 6 plies). */
  replyLine: string[];
  secondUci: string | null;
  secondLoss: number;
  phase: Phase;
  inBook: boolean;
  unusual: string | null;
  timeSpentMs: number;
  clockAfterMs: number | null;
  /** Whether a quick (depth-2) look finds the engine's best move here (null = unknown). */
  shallowAgree?: boolean | null;
  /**
   * Style flags: '+' check, 'x' capture, 'S' material offered (sound or not), 'P' pawn storm,
   * 'Q' queen trade, 'O' castled kingside, 'o' castled queenside, 'K' king walk, 'F' flank thrust.
   */
  flags?: string;
}

export interface CriticalMoment {
  ply: number;
  fenBefore: string;
  playedSan: string;
  playedUci: string;
  bestSan: string;
  bestUci: string;
  bestLine: string[];
  loss: number;
  cls: MoveClass;
  /** Plain-English explanation of why the move was a problem. */
  why: string;
  /** Mover-POV win% before and after. */
  winBefore: number;
  winAfter: number;
}

export interface GameAnalysis {
  version: number;
  preset: AnalysisPreset;
  nodes: number;
  createdAt: number;
  durationMs: number;
  userColor: 'w' | 'b';
  /** White-POV win% for each position (moves + 1). */
  whiteWin: number[];
  /** White-POV centipawns per position (for display). */
  whiteCp: number[];
  moves: MoveAnalysis[];
  accuracy: { w: number | null; b: number | null };
  quality: { w: SideQuality | null; b: SideQuality | null };
  phases: Phase[];
  opening: (OpeningInfo & { exitWin: number | null; exitSound: boolean | null }) | null;
  critical: CriticalMoment[];
  time: TimeReport | null;
  patterns: PatternHit[];
  counts: { w: Partial<Record<MoveClass, number>>; b: Partial<Record<MoveClass, number>> };
  story: string;
}

function sanLine(fen: string, ucis: string[], max = 6): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const u of ucis.slice(0, max)) {
    try {
      out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
    } catch {
      break;
    }
  }
  return out;
}

function bestCaptureGain(chess: Chess): number {
  let best = 0;
  for (const m of chess.moves({ verbose: true })) {
    if (!m.captured) continue;
    const v = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }[m.captured] ?? 0;
    if (v <= best) continue;
    chess.move(m);
    const g = v - exchangeGain(chess, m.to as Square);
    chess.undo();
    best = Math.max(best, g);
  }
  return best;
}

export interface AnalyzeOptions {
  preset: AnalysisPreset;
  onProgress?: (done: number, total: number, partial: PositionEval[]) => void;
  signal?: { aborted: boolean };
  /** Awaited before every engine search, to go easy on the CPU while a game is on. */
  pace?: () => Promise<void>;
}

/** Full post-game analysis of one game (spec §2). */
export async function analyzeGame(engine: EngineClient, game: GameRecord, opts: AnalyzeOptions): Promise<GameAnalysis> {
  const t0 = Date.now();
  await loadOpenings();
  const budget = ANALYSIS_BUDGET[opts.preset];
  const uci = game.moves.map((m) => m.uci);
  const partial: PositionEval[] = [];
  const evals = await evaluateGame(
    engine,
    game.startFen,
    uci,
    budget,
    (done, total, latest) => {
      partial.push(latest);
      opts.onProgress?.(done, total, partial);
    },
    opts.signal,
    opts.pace,
  );
  const shallow = await shallowBestMoves(engine, game.startFen, uci, opts.signal, opts.pace);
  return buildAnalysis(game, evals, opts.preset, budget.nodes, Date.now() - t0, shallow);
}

/** Pure part of the analysis (everything after the engine pass) — unit-testable. */
export function buildAnalysis(game: GameRecord, evals: PositionEval[], preset: AnalysisPreset, nodes: number, durationMs: number, shallow?: Array<string | null>): GameAnalysis {
  const uci = game.moves.map((m) => m.uci);
  const firstMover: 'w' | 'b' = game.startFen.split(' ')[1] === 'b' ? 'b' : 'w';
  const me: MoveEval[] = moveEvals(evals, uci, firstMover);
  const standardStart = game.startFen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w');
  const opening = standardStart ? identifyOpening(uci) : null;
  const lastBookPly = opening?.lastBookPly ?? -1;

  const chess = new Chess(game.startFen);
  const fensBefore: string[] = [];
  const seen = new Set<string>();
  const moves: MoveAnalysis[] = [];
  const feats: MoveFeatures[] = [];
  for (let i = 0; i < uci.length; i++) fensBefore.push(i === 0 ? game.startFen : game.moves[i - 1]!.fen);
  const phases = computePhases(fensBefore, lastBookPly);

  for (let i = 0; i < uci.length; i++) {
    const fen = fensBefore[i]!;
    chess.load(fen);
    const legal = chess.moves({ verbose: true });
    const u = uci[i]!;
    const mv = legal.find((m) => m.lan === u) ?? legal[0]!;
    const f = moveFeatures(fen, mv, { ply: i, seen });
    feats.push(f);
    seen.add(fen.split(' ').slice(0, 4).join(' '));
    const m = me[i]!;
    const before = evals[i]!;
    const second = before.lines[1];
    const bestWin = m.winBefore;
    const secondLoss = second ? Math.max(0, bestWin - winPercent(second.cp)) : Infinity;
    const isSecond = !!second && second.uci === u;
    const inBook = i <= lastBookPly;
    const bcg = bestCaptureGain(chess);
    const bestMv = legal.find((x) => x.lan === m.bestUci);
    const bestIsWinningCapture = !!bestMv?.captured && bcg >= 2 && moveFeatures(fen, bestMv, { ply: i }).exchange >= 2;
    const cls = classify({
      loss: m.loss,
      winBefore: m.winBefore,
      winAfter: m.winAfter,
      isBest: m.isBest,
      isSecond,
      secondLoss,
      inBook,
      legalCount: legal.length,
      f,
      phase: phases[i]!,
      bestCaptureGain: bcg,
      bestIsWinningCapture,
      inCheck: chess.inCheck(),
    });
    const after = evals[i + 1]!;
    moves.push({
      ply: i,
      color: m.color,
      san: game.moves[i]!.san,
      uci: u,
      fenBefore: fen,
      cls,
      loss: m.loss,
      accuracy: moveAccuracy(m.loss),
      winBefore: m.winBefore,
      winAfter: m.winAfter,
      cpAfter: m.cpAfter,
      bestUci: m.bestUci,
      bestSan: sanLine(fen, [m.bestUci], 1)[0] ?? m.bestUci,
      bestLine: sanLine(fen, before.lines[0]?.pv ?? [m.bestUci]),
      replyLine: after.lines[0] ? sanLine(game.moves[i]!.fen, after.lines[0].pv) : [],
      secondUci: second?.uci ?? null,
      secondLoss: Number.isFinite(secondLoss) ? secondLoss : 100,
      phase: phases[i]!,
      inBook,
      unusual: cls === 'creative' ? (f.flankThrust ? 'flank pawn thrust' : f.rim ? 'knight to the rim' : f.kingWalk ? 'king walk' : f.promotion ? 'underpromotion' : f.retreat ? 'retreat to the back rank' : 'declined a capture') : null,
      timeSpentMs: game.moves[i]!.timeSpentMs,
      clockAfterMs: game.moves[i]!.clockAfterMs,
      shallowAgree: shallow?.[i] ? shallow[i] === m.bestUci : null,
      flags:
        (f.check ? '+' : '') +
        (f.capture ? 'x' : '') +
        (f.materialRisk >= 1 ? 'S' : '') +
        (f.pawnStorm ? 'P' : '') +
        (f.queenTrade ? 'Q' : '') +
        (mv.isKingsideCastle() ? 'O' : mv.isQueensideCastle() ? 'o' : '') +
        (f.kingWalk ? 'K' : '') +
        (f.flankThrust ? 'F' : ''),
    });
  }

  const whiteCp = evals.map((p, i) => {
    const stmWhite = (i % 2 === 0) === (firstMover === 'w');
    const cp = positionCp(p);
    return stmWhite ? cp : -cp;
  });
  const whiteWin = whiteCp.map((cp) => winPercent(cp));
  const plyQ = me.map((m) => ({ ply: m.ply, color: m.color, loss: m.loss, winBefore: m.winBefore, winAfter: m.winAfter }));
  const quality = { w: sideQuality(plyQ, 'w', phases), b: sideQuality(plyQ, 'b', phases) };
  const accuracy = gameAccuracy(whiteWin, firstMover);

  const patterns = detectPatterns({ game, moves, feats, evals, userColor: game.userColor });

  // Critical moments: the user's biggest swings (3–5), most severe first.
  const userMoves = moves.filter((m) => m.color === game.userColor);
  const critical: CriticalMoment[] = userMoves
    .filter((m) => m.loss >= 8 && (m.cls === 'mistake' || m.cls === 'blunder' || m.cls === 'missedWin' || m.cls === 'inaccuracy'))
    .sort((a, b) => b.loss - a.loss)
    .slice(0, 5)
    .sort((a, b) => a.ply - b.ply)
    .map((m) => ({
      ply: m.ply,
      fenBefore: m.fenBefore,
      playedSan: m.san,
      playedUci: m.uci,
      bestSan: m.bestSan,
      bestUci: m.bestUci,
      bestLine: m.bestLine,
      loss: m.loss,
      cls: m.cls,
      winBefore: m.winBefore,
      winAfter: m.winAfter,
      why: explainMoment(m, feats[m.ply]!, evals, game, patterns.filter((p) => p.ply === m.ply)),
    }));

  let exitWin: number | null = null;
  let exitSound: boolean | null = null;
  if (opening?.leftTheoryPly != null) {
    const p = opening.leftTheoryPly;
    const mv = moves[p];
    if (mv) {
      exitWin = mv.color === game.userColor ? mv.winAfter : 100 - mv.winAfter;
      exitSound = mv.loss < 5;
    }
  }

  const counts: GameAnalysis['counts'] = { w: {}, b: {} };
  for (const m of moves) counts[m.color][m.cls] = (counts[m.color][m.cls] ?? 0) + 1;

  const time = timeReport({
    moves: game.moves,
    userColor: game.userColor,
    baseMs: game.baseSec * 1000,
    losses: moves.map((m) => m.loss),
    criticality: moves.map((m) => m.secondLoss),
    phases,
  });

  const analysis: GameAnalysis = {
    version: ANALYSIS_VERSION,
    preset,
    nodes,
    createdAt: Date.now(),
    durationMs,
    userColor: game.userColor,
    whiteWin,
    whiteCp,
    moves,
    accuracy,
    quality,
    phases,
    opening: opening ? { ...opening, exitWin, exitSound } : null,
    critical,
    time,
    patterns,
    counts,
    story: '',
  };
  analysis.story = gameStory(analysis, game);
  return analysis;
}
