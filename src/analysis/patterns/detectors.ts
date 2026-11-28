import { Chess, type Square } from 'chess.js';
import type { Detector, PatternHit } from './index';
import { PIECE_VALUE } from '../../core/material';
import { forkOf, listNames, materialAfterLine, moveLabel, PIECE_NAME } from './tactics';
import { isDecided } from '../quality';

/**
 * Pattern detectors (spec §2.7). Every detector requires BOTH a board condition
 * (checked with chess.js) AND engine confirmation (the engine's own line shows the
 * pattern and it cost/gained real winning chances). Wrong tags are worse than none,
 * so each one errs on the side of silence. All are about the user's own moves.
 */

const ERR = 10; // minimum win%-loss for an error-type pattern

function userPlies(ctx: Parameters<Detector>[0]) {
  return ctx.moves.filter((m) => m.color === ctx.userColor);
}

/** Hung a piece: after your move the engine's best reply wins a piece (≥ 3) you left en prise. */
export const hungPiece: Detector = (ctx) => {
  const out: PatternHit[] = [];
  for (const m of userPlies(ctx)) {
    if (m.loss < ERR || isDecided(m.winBefore, m.winAfter)) continue;
    const f = ctx.feats[m.ply];
    const reply = ctx.evals[m.ply + 1]?.lines[0];
    if (!f || !reply || !f.hangingSquare || f.leavesHanging < 2) continue;
    if (reply.uci.slice(2, 4) !== f.hangingSquare) continue;
    const after = new Chess(ctx.game.moves[m.ply]!.fen);
    const victim = after.get(f.hangingSquare as Square);
    if (!victim || victim.color !== m.color || (PIECE_VALUE[victim.type] ?? 0) < 3) continue;
    // Confirm the material really goes: the engine's line nets ≥ 2 for the opponent.
    const net = -materialAfterLine(ctx.game.moves[m.ply]!.fen, reply.pv.slice(0, 6), m.color) - f.capture;
    if (net < 2) continue;
    const capturedName = f.capture ? PIECE_NAME[new Chess(m.fenBefore).get(m.uci.slice(2, 4) as Square)?.type ?? 'p'] : null;
    const detail =
      capturedName && f.hangingSquare === m.uci.slice(2, 4)
        ? `${moveLabel(m.ply, m.san)} gave up your ${PIECE_NAME[victim.type]} for a ${capturedName} — ${m.replyLine[0]} takes it back.`
        : `${moveLabel(m.ply, m.san)} left your ${PIECE_NAME[victim.type]} on ${f.hangingSquare} unprotected — ${m.replyLine[0]} wins it.`;
    out.push({ id: 'hungPiece', ply: m.ply, color: m.color, detail });
  }
  return out;
};

/** Missed a free capture: an undefended enemy piece could be taken (the engine's best move), and you didn't. */
export const missedFreeCapture: Detector = (ctx) => {
  const out: PatternHit[] = [];
  for (const m of userPlies(ctx)) {
    if (m.loss < ERR) continue;
    const best = ctx.evals[m.ply]?.lines[0];
    if (!best) continue;
    const c = new Chess(m.fenBefore);
    const targetSq = best.uci.slice(2, 4) as Square;
    const target = c.get(targetSq);
    if (!target || target.color === m.color) continue;
    const value = PIECE_VALUE[target.type] ?? 0;
    // Truly undefended: the capture keeps everything (full value, nothing given back).
    if (c.isAttacked(targetSq, target.color)) continue;
    let mv;
    try {
      mv = c.move({ from: best.uci.slice(0, 2), to: best.uci.slice(2, 4), promotion: best.uci[4] });
    } catch {
      continue;
    }
    if (!mv.captured || value < 1) continue;
    // Did the user capture the same piece another way? Then it's not missed.
    if (m.uci.slice(2, 4) === best.uci.slice(2, 4)) continue;
    out.push({ id: 'missedFreeCapture', ply: m.ply, color: m.color, detail: `The ${PIECE_NAME[target.type]} on ${targetSq} was free: ${m.bestSan} would have won it.` });
  }
  return out;
};

/** Missed mate: you had a forced mate in ≤ 3 and the move played gave it up. */
export const missedMate: Detector = (ctx) => {
  const out: PatternHit[] = [];
  for (const m of userPlies(ctx)) {
    const best = ctx.evals[m.ply]?.lines[0];
    const after = ctx.evals[m.ply + 1];
    if (!best?.mate || best.mate < 1 || best.mate > 3) continue;
    if (after?.terminal === 'checkmate') continue;
    const stillMating = after?.lines[0]?.mate !== undefined && after.lines[0].mate < 0;
    if (stillMating) continue;
    out.push({ id: 'missedMate', ply: m.ply, color: m.color, detail: `You had mate in ${best.mate}: ${m.bestLine.slice(0, best.mate * 2 - 1).join(' ')}.` });
  }
  return out;
};

/** Allowed mate: your move let the opponent force mate in ≤ 3, when it could have been avoided. */
export const allowedMate: Detector = (ctx) => {
  const out: PatternHit[] = [];
  for (const m of userPlies(ctx)) {
    const before = ctx.evals[m.ply]?.lines[0];
    const after = ctx.evals[m.ply + 1]?.lines[0];
    if (!after?.mate || after.mate < 1 || after.mate > 3) continue;
    if (before?.mate !== undefined && before.mate < 0) continue; // mate was already unavoidable
    out.push({ id: 'allowedMate', ply: m.ply, color: m.color, detail: `${moveLabel(m.ply, m.san)} allowed mate in ${after.mate}: ${m.replyLine.slice(0, after.mate * 2 - 1).join(' ')}.` });
  }
  return out;
};

/** Missed fork: the engine's best move was a safe fork that wins material, and you played something else. */
export const missedFork: Detector = (ctx) => {
  const out: PatternHit[] = [];
  for (const m of userPlies(ctx)) {
    if (m.loss < ERR) continue;
    const best = ctx.evals[m.ply]?.lines[0];
    if (!best) continue;
    const fork = forkOf(m.fenBefore, best.uci);
    if (!fork) continue;
    if (materialAfterLine(m.fenBefore, best.pv.slice(0, 7), m.color) < 2) continue;
    out.push({ id: 'missedFork', ply: m.ply, color: m.color, detail: `${m.bestSan} was a ${PIECE_NAME[fork.piece]} fork, hitting the ${listNames(fork.names)}.` });
  }
  return out;
};

/** Allowed a fork: after your move, the opponent's best reply is a safe fork that wins material. */
export const allowedFork: Detector = (ctx) => {
  const out: PatternHit[] = [];
  for (const m of userPlies(ctx)) {
    if (m.loss < ERR || isDecided(m.winBefore, m.winAfter)) continue;
    const reply = ctx.evals[m.ply + 1]?.lines[0];
    if (!reply) continue;
    const afterFen = ctx.game.moves[m.ply]!.fen;
    const fork = forkOf(afterFen, reply.uci);
    if (!fork) continue;
    if (-materialAfterLine(afterFen, reply.pv.slice(0, 7), m.color) < 2) continue;
    out.push({ id: 'allowedFork', ply: m.ply, color: m.color, detail: `${moveLabel(m.ply, m.san)} walked into ${m.replyLine[0]}, a ${PIECE_NAME[fork.piece]} fork on your ${listNames(fork.names)}.` });
  }
  return out;
};

/** King on its back rank with no flight square off it (blocked by own pieces or covered). */
export function boxedOnBackRank(c: Chess, color: 'w' | 'b'): boolean {
  const k = c.findPiece({ type: 'k', color })[0];
  if (!k) return false;
  const back = color === 'w' ? '1' : '8';
  const second = color === 'w' ? '2' : '7';
  if (k[1] !== back) return false;
  const files = 'abcdefgh';
  const fi = files.indexOf(k[0]!);
  const them = color === 'w' ? 'b' : 'w';
  for (const df of [-1, 0, 1]) {
    const f = files[fi + df];
    if (!f) continue;
    const sq = `${f}${second}` as Square;
    const p = c.get(sq);
    if (p && p.color === color) continue;
    if (c.isAttacked(sq, them)) continue;
    return false; // a flight square exists
  }
  return true;
}

/**
 * Back-rank weakness: after your move, the engine's line has the opponent's rook or
 * queen give check on your back rank while your king is boxed in — and it leads to mate
 * or wins ≥ 3 points.
 */
export const backRank: Detector = (ctx) => {
  const out: PatternHit[] = [];
  for (const m of userPlies(ctx)) {
    if (m.loss < ERR) continue;
    const reply = ctx.evals[m.ply + 1]?.lines[0];
    if (!reply) continue;
    const afterFen = ctx.game.moves[m.ply]!.fen;
    const c = new Chess(afterFen);
    const back = m.color === 'w' ? '1' : '8';
    let hit = false;
    for (let k = 0; k < Math.min(reply.pv.length, 6); k++) {
      const u = reply.pv[k]!;
      const moverIsOpp = k % 2 === 0;
      let mv;
      try {
        mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      } catch {
        break;
      }
      if (moverIsOpp && (mv.piece === 'r' || mv.piece === 'q') && mv.to[1] === back && c.inCheck()) {
        c.undo();
        const boxed = boxedOnBackRank(c, m.color);
        c.move(mv);
        if (boxed) hit = true;
        break;
      }
    }
    if (!hit) continue;
    const decisive = (reply.mate !== undefined && reply.mate > 0) || -materialAfterLine(afterFen, reply.pv.slice(0, 8), m.color) >= 3;
    if (!decisive) continue;
    out.push({ id: 'backRank', ply: m.ply, color: m.color, detail: `Your king had no escape square: after ${moveLabel(m.ply, m.san)}, ${m.replyLine.slice(0, 3).join(' ')} exploits the back rank.` });
  }
  return out;
};

/** Your POV win% after each of your moves. */
function myWin(ctx: Parameters<Detector>[0]) {
  return userPlies(ctx).map((m) => ({ ply: m.ply, win: m.winAfter }));
}

function userResult(ctx: Parameters<Detector>[0]): number {
  const r = ctx.game.result;
  if (r === '1/2-1/2' || r === '*') return 0.5;
  return (r === '1-0') === (ctx.userColor === 'w') ? 1 : 0;
}

/** Didn't convert: winning (≥ 85%) for at least two of your moves, yet the game wasn't won. */
export const notConverted: Detector = (ctx) => {
  if (userResult(ctx) === 1) return [];
  const w = myWin(ctx);
  for (let i = 1; i < w.length; i++)
    if (w[i - 1]!.win >= 85 && w[i]!.win >= 85)
      return [{ id: 'notConverted', ply: w[i - 1]!.ply, color: ctx.userColor, detail: `You were clearly winning around move ${Math.floor(w[i - 1]!.ply / 2) + 1} (${Math.round(w[i - 1]!.win)}%), but the game ended in a ${userResult(ctx) === 0.5 ? 'draw' : 'loss'}.` }];
  return [];
};

/** Saved a lost position: losing (≤ 15%) for at least two of your moves, yet you didn't lose. */
export const savedLost: Detector = (ctx) => {
  if (userResult(ctx) === 0) return [];
  const w = myWin(ctx);
  for (let i = 1; i < w.length; i++)
    if (w[i - 1]!.win <= 15 && w[i]!.win <= 15)
      return [{ id: 'savedLost', ply: w[i - 1]!.ply, color: ctx.userColor, detail: `You were losing around move ${Math.floor(w[i - 1]!.ply / 2) + 1} (${Math.round(w[i - 1]!.win)}%) but fought back to ${userResult(ctx) === 1 ? 'win' : 'draw'}.` }];
  return [];
};

export const ALL_DETECTORS: Detector[] = [hungPiece, missedFreeCapture, missedMate, allowedMate, missedFork, allowedFork, backRank, notConverted, savedLost];
