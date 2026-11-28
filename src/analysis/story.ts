import { Chess, type Square } from 'chess.js';
import type { GameRecord } from '../game/types';
import { moveFeatures, type MoveFeatures } from '../bots/features';
import type { PositionEval } from './engineEval';
import type { GameAnalysis, MoveAnalysis } from './analyzeGame';
import type { PatternHit } from './patterns';
import { PIECE_VALUE } from '../core/material';
import { CELEBRATED_CLASSES } from './classify';

const PIECE_NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export function moveNo(ply: number, color: 'w' | 'b'): string {
  const n = Math.floor(ply / 2) + 1;
  return color === 'w' ? `${n}.` : `${n}...`;
}

/** Material balance (mover-of-`fen` POV) change after playing `ucis` from `fen`. */
export function materialSwing(fen: string, ucis: string[], pov: 'w' | 'b'): number {
  const c = new Chess(fen);
  const bal = () => {
    let s = 0;
    for (const row of c.board()) for (const p of row) if (p) s += (p.color === pov ? 1 : -1) * (PIECE_VALUE[p.type] ?? 0);
    return s;
  };
  const start = bal();
  for (const u of ucis) {
    try {
      c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    } catch {
      break;
    }
  }
  return bal() - start;
}

export function materialWords(points: number): string {
  const p = Math.abs(points);
  if (p >= 9) return 'the queen';
  if (p >= 5) return p === 5 ? 'a rook' : 'a lot of material';
  if (p === 2) return 'the exchange';
  if (p >= 3) return 'a piece';
  if (p === 1) return 'a pawn';
  return `${p} pawns`;
}

/** Explain in plain language why a user move was a problem. */
export function explainMoment(m: MoveAnalysis, f: MoveFeatures, evals: PositionEval[], game: GameRecord, hits: PatternHit[]): string {
  const after = evals[m.ply + 1];
  const before = evals[m.ply];
  const oppReply = after?.lines[0];
  const bestLine = before?.lines[0];
  const parts: string[] = [];
  const pov = m.color;

  // Pattern detectors give the most specific reason.
  for (const h of hits) parts.push(h.detail);
  if (parts.length) return finish(parts, m);

  if (oppReply?.mate !== undefined && oppReply.mate > 0) {
    parts.push(`This allows a forced mate in ${oppReply.mate}: ${m.replyLine.slice(0, Math.min(6, oppReply.mate * 2 - 1)).join(' ')}.`);
    return finish(parts, m);
  }
  if (bestLine?.mate !== undefined && bestLine.mate > 0) {
    parts.push(`You had a forced mate in ${bestLine.mate}: ${m.bestLine.slice(0, bestLine.mate * 2 - 1).join(' ')}.`);
    return finish(parts, m);
  }
  if (f.leavesHanging >= 2 && f.hangingSquare && oppReply?.uci.slice(2, 4) === f.hangingSquare) {
    const piece = new Chess(game.moves[m.ply]!.fen).get(f.hangingSquare as Square);
    const name = piece ? PIECE_NAME[piece.type] : 'piece';
    parts.push(`Your ${name} on ${f.hangingSquare} was left unprotected — ${m.replyLine[0]} wins it.`);
    return finish(parts, m);
  }
  // Double attack by the opponent's best reply.
  const afterFen = game.moves[m.ply]!.fen;
  if (oppReply) {
    const c = new Chess(afterFen);
    const reply = c.moves({ verbose: true }).find((x) => x.lan === oppReply.uci);
    if (reply) {
      const rf = moveFeatures(afterFen, reply, { ply: m.ply + 1 });
      const targets = rf.threatened.filter((sq) => sq !== reply.to);
      if (targets.length >= 2) {
        const board = new Chess(reply.after);
        const names = targets.map((sq) => {
          const p = board.get(sq as Square);
          return p ? `${p.type === 'k' ? 'king' : `${PIECE_NAME[p.type]} on ${sq}`}` : sq;
        });
        parts.push(`It runs into ${m.replyLine[0]}, which attacks your ${names.slice(0, -1).join(', ')} and ${names.at(-1)} at the same time.`);
        return finish(parts, m);
      }
    }
  }
  // Material won by the best line vs. lost after the played move (looking up to 10 plies).
  const bestGain = bestLine ? materialSwing(m.fenBefore, bestLine.pv.slice(0, 10), pov) : 0;
  const lostAfter = oppReply ? -materialSwing(afterFen, oppReply.pv.slice(0, 10), pov) : 0;
  const captured = f.capture;
  if (lostAfter - captured >= 1) {
    parts.push(`After ${m.replyLine.slice(0, 3).join(' ')}, you end up losing ${materialWords(lostAfter - captured)}.`);
  } else if (bestGain >= 1) {
    parts.push(`${m.bestSan} would have won ${materialWords(bestGain)} (${m.bestLine.slice(0, 4).join(' ')}).`);
  } else if (m.replyLine[0]?.includes('+')) {
    parts.push(`It gives your opponent ${m.replyLine[0]} and a dangerous initiative against your king.`);
  } else if (m.loss < 15) {
    parts.push(`No material is lost right away, but the position gets harder: after ${m.replyLine.slice(0, 2).join(' ')} your opponent has the easier game, while ${m.bestLine.slice(0, 3).join(' ')} kept things balanced.`);
  } else {
    parts.push(`The engine's line ${m.replyLine.slice(0, 4).join(' ')} shows the problem — it's a deep tactic rather than a simple loss of material.`);
  }
  return finish(parts, m);
}

function finish(parts: string[], m: MoveAnalysis): string {
  const pct = (x: number) => `${Math.round(x)}%`;
  return `${parts.join(' ')} Your winning chances went from ${pct(m.winBefore)} to ${pct(m.winAfter)}. Better was ${m.bestSan}.`;
}

/** 2–4 sentence plain-English story of the game from the user's point of view. */
export function gameStory(a: GameAnalysis, game: GameRecord): string {
  const me = game.userColor;
  const opp = me === 'w' ? game.black.name : game.white.name;
  const myWin = a.whiteWin.map((w) => (me === 'w' ? w : 100 - w));
  const result = game.result === '1/2-1/2' ? 'draw' : (game.result === '1-0') === (me === 'w') ? 'win' : 'loss';
  const sentences: string[] = [];

  if (a.opening) {
    const left = a.opening.leftTheoryPly;
    const article = /^[^:\s]+'s\b/.test(a.opening.name) ? '' : 'the ';
    let s = `You played ${article}${a.opening.name}`;
    if (left !== null && a.opening.leftBy === me) s += a.opening.exitSound ? `, leaving known theory on move ${Math.floor(left / 2) + 1} with a sound, less common move` : `, and left theory on move ${Math.floor(left / 2) + 1}`;
    else if (left !== null) s += `; ${opp} left theory on move ${Math.floor(left / 2) + 1}`;
    sentences.push(s + '.');
  }

  const peakIdx = myWin.indexOf(Math.max(...myWin));
  const troughIdx = myWin.indexOf(Math.min(...myWin));
  const peak = myWin[peakIdx] ?? 50;
  const trough = myWin[troughIdx] ?? 50;
  const moveAt = (posIdx: number) => Math.floor(Math.max(0, posIdx - 1) / 2) + 1;
  const myMoves = a.moves.filter((m) => m.color === me);
  const worst = [...myMoves].sort((x, y) => y.loss - x.loss)[0];
  const termination = game.termination;
  const how =
    termination === 'checkmate' ? 'by checkmate' : termination === 'timeout' ? 'on time' : termination === 'resignation' ? 'by resignation' : termination === 'repetition' ? 'by repetition' : '';

  if (result === 'win') {
    if (trough <= 25) sentences.push(`You were in real trouble around move ${moveAt(troughIdx)}, but kept fighting and turned it around to win ${how}.`);
    else if (peak >= 75) sentences.push(`You took control around move ${moveAt(myWin.findIndex((w) => w >= 75))} and converted it to a win ${how}.`);
    else sentences.push(`A close game that you won ${how}.`);
  } else if (result === 'loss') {
    if (peak >= 75) sentences.push(`You had a winning position around move ${moveAt(peakIdx)}${worst && worst.loss >= 10 ? `, but ${worst.san} on move ${Math.floor(worst.ply / 2) + 1} let it slip` : ' but it slipped away'}.`);
    else if (worst && worst.loss >= 15) sentences.push(`The turning point was ${moveNo(worst.ply, worst.color)} ${worst.san}, which cost about ${Math.round(worst.loss)}% winning chances; ${opp} took over from there.`);
    else sentences.push(`${opp} slowly outplayed you without one single big mistake — small edges added up.`);
  } else {
    if (peak >= 75) sentences.push(`You had winning chances around move ${moveAt(peakIdx)} but it ended in a draw.`);
    else if (trough <= 25) sentences.push(`You were worse around move ${moveAt(troughIdx)} but defended well to hold the draw.`);
    else sentences.push('A balanced game that ended in a draw.');
  }

  const acc = a.accuracy[me];
  const oppAcc = a.accuracy[me === 'w' ? 'b' : 'w'];
  if (acc != null) sentences.push(`Your accuracy was ${Math.round(acc)}%${oppAcc != null ? ` (${opp}: ${Math.round(oppAcc)}%)` : ''}.`);

  const celebrated = myMoves.filter((m) => CELEBRATED_CLASSES.includes(m.cls));
  if (celebrated.length) {
    const c = celebrated[0]!;
    sentences.push(`Nice touch: ${moveNo(c.ply, c.color)} ${c.san} was ${c.cls === 'creative' ? 'a creative, sound idea' : c.cls === 'brilliant' ? 'a brilliant sacrifice' : 'a bold, sound sacrifice'}${celebrated.length > 1 ? ` — one of ${celebrated.length} such moves` : ''}.`);
  }
  return sentences.slice(0, 4).join(' ');
}
