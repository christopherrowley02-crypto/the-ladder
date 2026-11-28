import { describe, expect, it } from 'vitest';
import { computeStats } from './stats';
import { improvement, insights } from './insights';
import type { GameRecord } from '../game/types';
import type { GameAnalysis, MoveAnalysis } from '../analysis/analyzeGame';
import type { PatternId } from '../analysis/patterns';

let id = 1;
function fake(opts: { result: GameRecord['result']; botId?: string; acc?: number; phases?: Partial<Record<'opening' | 'middlegame' | 'endgame', number>>; patterns?: PatternId[]; winCurve?: number[]; daysAgo?: number; blunders?: number }) {
  const gid = id++;
  const game = {
    id: gid,
    createdAt: Date.now() - (opts.daysAgo ?? 0) * 86_400_000 + gid,
    userColor: 'w',
    result: opts.result,
    category: 'blitz',
    baseSec: 180,
    botId: opts.botId ?? 'pip',
    moves: new Array(60).fill(0).map((_, i) => ({ color: i % 2 ? 'b' : 'w', timeSpentMs: 3000, clockAfterMs: 120_000, san: 'a3', uci: 'a2a3', fen: '' })),
    mode: 'free',
  } as unknown as GameRecord;
  const moves: MoveAnalysis[] = (opts.winCurve ?? [50, 50, 50]).map((w, i) => ({ ply: i * 2, color: 'w', winAfter: w, winBefore: w, loss: 0, cls: i < (opts.blunders ?? 0) ? 'blunder' : 'good', flags: '', accuracy: 90, phase: 'middlegame', timeSpentMs: 3000 }) as unknown as MoveAnalysis);
  const phaseAccuracy: Record<string, { acc: number; n: number }> = {};
  for (const [k, v] of Object.entries(opts.phases ?? {})) phaseAccuracy[k] = { acc: v, n: 8 };
  const a = {
    userColor: 'w',
    accuracy: { w: opts.acc ?? 80, b: 75 },
    quality: { w: { n: 30, accuracy: opts.acc ?? 80, meanLoss: 3, phaseAccuracy }, b: null },
    moves,
    patterns: (opts.patterns ?? []).map((p) => ({ id: p, ply: 4, color: 'w', detail: '' })),
    opening: { family: 'Italian Game', name: 'Italian Game: Giuoco Piano', eco: 'C50' },
    time: null,
  } as unknown as GameAnalysis;
  return { game, a };
}

function build(list: ReturnType<typeof fake>[]) {
  return computeStats(
    list.map((x) => x.game),
    new Map(list.map((x) => [x.game.id!, x.a])),
  );
}

describe('profile stats & insights', () => {
  it('stays quiet with fewer than 5 games', () => {
    const s = build([fake({ result: '1-0', phases: { middlegame: 90, endgame: 60 } }), fake({ result: '0-1', patterns: ['hungPiece'] })]);
    expect(insights(s)).toEqual([]);
    expect(improvement(s)).toEqual([]);
  });

  it('finds an endgame weakness with its sample size', () => {
    const list = Array.from({ length: 6 }, () => fake({ result: '1/2-1/2', phases: { middlegame: 88, endgame: 70 } }));
    const ins = insights(build(list));
    const w = ins.find((i) => i.kind === 'weakness' && i.text.includes('endgame'));
    expect(w?.text).toMatch(/endgame accuracy \(70%\) lags your middlegame \(88%\) by 18 points/);
    expect(w?.evidence).toMatch(/6 games/);
  });

  it('reports conversion rate and recurring patterns', () => {
    const list = [
      ...Array.from({ length: 4 }, () => fake({ result: '1-0', winCurve: [60, 90, 95] })),
      ...Array.from({ length: 2 }, () => fake({ result: '1/2-1/2', winCurve: [60, 90, 70], patterns: ['hungPiece'] })),
    ];
    const ins = insights(build(list));
    expect(ins.some((i) => /convert winning positions 67%/.test(i.text))).toBe(true);
    expect(ins.some((i) => /Hung a piece in 33%/.test(i.text))).toBe(true);
  });

  it('detects struggling against positional bots', () => {
    const list = [
      ...Array.from({ length: 5 }, () => fake({ result: '0-1', botId: 'hobb' })), // grinder
      ...Array.from({ length: 8 }, () => fake({ result: '1-0', botId: 'wren' })), // attacker
    ];
    const ins = insights(build(list));
    expect(ins.some((i) => i.kind === 'weakness' && /slow, positional bots: 0%/.test(i.text))).toBe(true);
  });

  it('tracks improvement between windows', () => {
    const old = Array.from({ length: 6 }, () => fake({ result: '0-1', acc: 70, blunders: 2, daysAgo: 45 }));
    const recent = Array.from({ length: 6 }, () => fake({ result: '1-0', acc: 80, blunders: 0, daysAgo: 2 }));
    const imp = improvement(build([...old, ...recent]));
    expect(imp.length).toBe(2);
    const acc = imp[0]!.items.find((i) => i.label === 'Accuracy')!;
    expect(acc.better).toBe(true);
    expect(acc.text).toMatch(/improved from 70% to 80%/);
    expect(imp[0]!.items.find((i) => i.label === 'Blunders per game')!.better).toBe(true);
  });

  it('aggregates openings and results', () => {
    const s = build(Array.from({ length: 3 }, (_, i) => fake({ result: i ? '1-0' : '0-1' })));
    expect(s.openings.w[0]!.family).toBe('Italian Game');
    expect(s.openings.w[0]!.n).toBe(3);
    expect(Math.round(s.results.overall.score)).toBe(67);
  });
});
