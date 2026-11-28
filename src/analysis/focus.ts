import type { GameAnalysis } from './analyzeGame';
import type { PatternId } from './patterns';
import { PATTERN_INFO } from './patterns/info';

export interface FocusPoint {
  title: string;
  body: string;
  /** Plies in this game that illustrate it. */
  plies: number[];
  kind: 'pattern' | 'time' | 'phase' | 'positive';
}

const ORDINAL = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh'];

function negativePatterns(a: GameAnalysis): Map<PatternId, number[]> {
  const out = new Map<PatternId, number[]>();
  for (const p of a.patterns) {
    if (p.color !== a.userColor || PATTERN_INFO[p.id].positive) continue;
    out.set(p.id, [...(out.get(p.id) ?? []), p.ply]);
  }
  return out;
}

/**
 * One or two focus points for the next game, from this game and recent history
 * (`history`: earlier analyses, most recent first).
 */
export function focusPoints(current: GameAnalysis, history: GameAnalysis[]): FocusPoint[] {
  const out: FocusPoint[] = [];
  const now = negativePatterns(current);
  const recent = history.slice(0, 9).map(negativePatterns);

  // 1. Recurring patterns (streaks or frequent in the last 10 games).
  const scored = [...now.entries()].map(([id, plies]) => {
    let streak = 1;
    for (const h of recent) {
      if (h.has(id)) streak++;
      else break;
    }
    const freq = 1 + recent.filter((h) => h.has(id)).length;
    return { id, plies, streak, freq };
  });
  scored.sort((a, b) => b.streak - a.streak || b.freq - a.freq);
  for (const s of scored) {
    if (out.length >= 2) break;
    const info = PATTERN_INFO[s.id];
    const label = info.label.toLowerCase();
    let title: string;
    if (s.streak >= 2) title = `${ORDINAL[Math.min(s.streak, 7)] ?? `${s.streak}th`} game in a row: ${label}`;
    else if (s.freq >= 3) title = `${info.label} — ${s.freq} of your last ${Math.min(10, history.length + 1)} games`;
    else title = info.label;
    const detail = current.patterns.find((p) => p.id === s.id && p.color === current.userColor)?.detail ?? '';
    out.push({ title, body: `${detail} ${info.advice}`.trim(), plies: s.plies, kind: 'pattern' });
  }
  if (out.length >= 2) return out;

  // 2. Time trouble that keeps costing points.
  const t = current.time;
  if (t && t.lowTime.moves >= 3 && t.lowTime.errors / t.lowTime.moves > t.normalTime.errors / Math.max(1, t.normalTime.moves) + 0.1) {
    const before = history.slice(0, 5).filter((h) => h.time && h.time.lowTime.moves >= 3 && h.time.lowTime.errors > 0).length;
    out.push({
      title: before >= 1 ? 'Time trouble is costing you points' : 'Watch the clock',
      body: `${t.lowTime.errors} of your ${t.lowTime.moves} moves under time pressure were mistakes${before ? ` (and it happened in ${before} of your previous 5 timed games)` : ''}. Spend less time on routine opening moves so you have time when it matters.`,
      plies: [],
      kind: 'time',
    });
  }
  if (out.length >= 2) return out;

  // 3. Phase gap, confirmed by history.
  const q = current.quality[current.userColor];
  if (q) {
    const phases = (['opening', 'middlegame', 'endgame'] as const).filter((p) => (q.phaseAccuracy[p]?.n ?? 0) >= 6);
    const avg = (p: (typeof phases)[number]) => {
      const xs = [current, ...history.slice(0, 9)].map((h) => h.quality[h.userColor]?.phaseAccuracy[p]).filter((x): x is { acc: number; n: number } => !!x && x.n >= 4);
      return xs.length >= 3 ? xs.reduce((s, x) => s + x.acc, 0) / xs.length : null;
    };
    const vals = phases.map((p) => ({ p, now: q.phaseAccuracy[p]!.acc, hist: avg(p) }));
    const weakest = [...vals].sort((a, b) => a.now - b.now)[0];
    const strongest = [...vals].sort((a, b) => b.now - a.now)[0];
    if (weakest && strongest && strongest.now - weakest.now >= 12 && weakest.hist !== null && strongest.hist !== null && strongest.hist - weakest.hist >= 8)
      out.push({
        title: `Your ${weakest.p} needs attention`,
        body: `Your ${weakest.p} accuracy (${Math.round(weakest.now)}% this game, ${Math.round(weakest.hist)}% recently) trails your ${strongest.p} (${Math.round(strongest.hist)}% recently).`,
        plies: [],
        kind: 'phase',
      });
  }

  // 4. If nothing went wrong, name what went right.
  if (!out.length) {
    const celebrated = current.moves.filter((m) => m.color === current.userColor && (m.cls === 'creative' || m.cls === 'bold' || m.cls === 'brilliant'));
    out.push({
      title: celebrated.length ? 'Keep trusting your ideas' : 'Solid game — keep it up',
      body: celebrated.length
        ? `${celebrated.length} of your moves were sound and unusual (e.g. ${celebrated[0]!.san}). Creativity backed by calculation is a real strength.`
        : 'No recurring weaknesses showed up this game. Next step: look for chances to take the initiative.',
      plies: celebrated.map((m) => m.ply),
      kind: 'positive',
    });
  }
  return out.slice(0, 2);
}
