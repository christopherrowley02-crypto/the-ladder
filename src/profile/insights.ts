import type { ProfileStats, GameEntry } from './stats';
import { MIN_GAMES } from './stats';
import { personality, type PersonalityId } from '../bots/personalities';
import { PATTERN_INFO } from '../analysis/patterns/info';
import type { PatternId } from '../analysis/patterns';

export interface Insight {
  kind: 'strength' | 'weakness';
  text: string;
  /** Sample behind the claim, e.g. "12 games". */
  evidence: string;
  /** History filter that shows the games behind it. */
  filter?: string;
  /** Sort key: how strong the signal is. */
  weight: number;
}

const r = Math.round;

function userWinCurve(e: GameEntry): number[] {
  const a = e.a!;
  return a.moves.filter((m) => m.color === e.game.userColor).map((m) => m.winAfter);
}

const GROUPS: Array<{ ids: PersonalityId[]; name: string }> = [
  { ids: ['grinder', 'turtle'], name: 'slow, positional bots' },
  { ids: ['attacker', 'trapper', 'wildcard'], name: 'sharp, tricky bots' },
  { ids: ['endgame'], name: 'endgame specialists' },
  { ids: ['greedy'], name: 'material grabbers' },
];

/** Strengths and weaknesses derived from data, each gated by sample size (spec §3). */
export function insights(s: ProfileStats): Insight[] {
  const out: Insight[] = [];
  const analysed = s.entries.filter((e) => e.a);

  // Phases.
  const ph = s.accuracy.phase;
  const phases = (['opening', 'middlegame', 'endgame'] as const).filter((p) => ph[p].acc !== null && ph[p].games >= MIN_GAMES);
  if (phases.length >= 2) {
    const sorted = [...phases].sort((a, b) => ph[b].acc! - ph[a].acc!);
    const best = sorted[0]!;
    const worst = sorted.at(-1)!;
    const gap = ph[best].acc! - ph[worst].acc!;
    if (gap >= 6)
      out.push({
        kind: 'weakness',
        text: `Your ${worst} accuracy (${r(ph[worst].acc!)}%) lags your ${best} (${r(ph[best].acc!)}%) by ${r(gap)} points.`,
        evidence: `${ph[worst].games} games, ${ph[worst].moves} ${worst} moves`,
        filter: `phase=${worst}`,
        weight: gap,
      });
    if (ph[best].acc! >= 85 || gap >= 6)
      out.push({ kind: 'strength', text: `The ${best} is your strongest phase (${r(ph[best].acc!)}% accuracy).`, evidence: `${ph[best].games} games, ${ph[best].moves} moves`, weight: gap / 2 + 2 });
  }

  // Converting winning positions / defending lost ones.
  const winning = analysed.filter((e) => userWinCurve(e).some((w) => w >= 85));
  if (winning.length >= MIN_GAMES) {
    const conv = winning.filter((e) => e.score === 1).length / winning.length;
    out.push({
      kind: conv >= 0.75 ? 'strength' : 'weakness',
      text: `You convert winning positions ${r(conv * 100)}% of the time${conv >= 0.75 ? '' : ' — when ahead, trade down and cut out counterplay'}.`,
      evidence: `${winning.length} games where you reached a winning position`,
      filter: 'pattern=notConverted',
      weight: Math.abs(conv - 0.7) * 20 + 3,
    });
  }
  const lost = analysed.filter((e) => userWinCurve(e).some((w) => w <= 15));
  if (lost.length >= MIN_GAMES) {
    const saved = lost.filter((e) => e.score > 0).length / lost.length;
    if (saved >= 0.3) out.push({ kind: 'strength', text: `You're hard to put away: you saved ${r(saved * 100)}% of positions that were objectively lost.`, evidence: `${lost.length} games`, filter: 'pattern=savedLost', weight: saved * 10 });
  }

  // Tactical patterns.
  if (analysed.length >= MIN_GAMES)
    for (const id of ['hungPiece', 'missedFreeCapture', 'allowedFork', 'missedFork', 'missedMate', 'allowedMate', 'backRank'] as PatternId[]) {
      const p = s.patterns[id];
      if (!p || p.pct < 20 || p.games < 2) continue;
      out.push({ kind: 'weakness', text: `${PATTERN_INFO[id].label} in ${r(p.pct)}% of your games. ${PATTERN_INFO[id].advice}`, evidence: `${p.games} of ${analysed.length} analysed games`, filter: `pattern=${id}`, weight: p.pct / 5 });
    }

  // Sharp vs quiet.
  const { sharp, quiet } = s.results.bySharpness;
  if (sharp.n >= MIN_GAMES && quiet.n >= MIN_GAMES) {
    if (sharp.score - quiet.score >= 15) out.push({ kind: 'strength', text: `Strong in tactical, sharp games: you score ${r(sharp.score)}% in them vs ${r(quiet.score)}% in quiet ones.`, evidence: `${sharp.n} sharp, ${quiet.n} quiet games`, weight: (sharp.score - quiet.score) / 5 });
    if (quiet.score - sharp.score >= 15) out.push({ kind: 'strength', text: `You do best in quiet, strategic games (${r(quiet.score)}% vs ${r(sharp.score)}% in sharp ones).`, evidence: `${quiet.n} quiet, ${sharp.n} sharp games`, weight: (quiet.score - sharp.score) / 5 });
  }

  // Opponent styles.
  const overall = s.results.overall.score;
  for (const g of GROUPS) {
    const es = s.entries.filter((e) => e.personality && g.ids.includes(e.personality));
    if (es.length < MIN_GAMES) continue;
    const score = (100 * es.reduce((a, e) => a + e.score, 0)) / es.length;
    if (score <= overall - 15) out.push({ kind: 'weakness', text: `You struggle against ${g.name}: ${r(score)}% vs your overall ${r(overall)}%.`, evidence: `${es.length} games`, filter: `style=${g.ids.join(',')}`, weight: (overall - score) / 5 });
    if (score >= overall + 15) out.push({ kind: 'strength', text: `You handle ${g.name} well: ${r(score)}% vs your overall ${r(overall)}%.`, evidence: `${es.length} games`, filter: `style=${g.ids.join(',')}`, weight: (score - overall) / 5 });
  }

  // Creativity.
  if (s.style.games >= MIN_GAMES && s.style.creativePerGame >= 0.4)
    out.push({ kind: 'strength', text: `You regularly find sound, unusual moves (${s.style.creativePerGame.toFixed(1)} creative, bold or brilliant moves per game). Keep trusting your ideas.`, evidence: `${s.style.games} analysed games`, weight: 4 + s.style.creativePerGame * 3 });

  // Time.
  for (const [cat, t] of Object.entries(s.time)) {
    if (!t || t.games < MIN_GAMES) continue;
    if (t.fastAcc !== null && t.slowAcc !== null && t.fastN >= 30 && t.slowN >= 30 && t.slowAcc - t.fastAcc >= 8)
      out.push({ kind: 'weakness', text: `In ${cat}, your accuracy drops when you move fast (${r(t.fastAcc)}% vs ${r(t.slowAcc)}% when you take your time).`, evidence: `${t.fastN} fast and ${t.slowN} slow moves`, weight: (t.slowAcc - t.fastAcc) / 3 });
    if (t.troubleGames / t.games >= 0.4) out.push({ kind: 'weakness', text: `You get into time trouble in ${r((100 * t.troubleGames) / t.games)}% of your ${cat} games.`, evidence: `${t.games} ${cat} games`, filter: `cat=${cat}`, weight: (10 * t.troubleGames) / t.games });
  }

  // Colour.
  const { w, b } = s.results.byColor;
  if (w.n >= MIN_GAMES && b.n >= MIN_GAMES && Math.abs(w.score - b.score) >= 20) {
    const better = w.score > b.score ? 'White' : 'Black';
    out.push({ kind: 'weakness', text: `You score much better with ${better} (${r(Math.max(w.score, b.score))}% vs ${r(Math.min(w.score, b.score))}%) — your ${better === 'White' ? 'Black' : 'White'} repertoire may need work.`, evidence: `${w.n} White, ${b.n} Black games`, filter: `color=${better === 'White' ? 'b' : 'w'}`, weight: Math.abs(w.score - b.score) / 5 });
  }

  return out.sort((a, b) => b.weight - a.weight);
}

export interface ImprovementItem {
  label: string;
  before: string;
  after: string;
  better: boolean | null;
  text: string;
}

export interface Improvement {
  basis: string;
  items: ImprovementItem[];
}

function windowStats(es: GameEntry[]) {
  const a = es.filter((e) => e.a);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : null);
  const blunders = a.map((e) => e.a!.moves.filter((m) => m.color === e.game.userColor && (m.cls === 'blunder' || m.cls === 'missedWin')).length);
  const phaseAcc = (p: 'opening' | 'middlegame' | 'endgame') => mean(a.map((e) => e.a!.quality[e.game.userColor]?.phaseAccuracy[p]).filter((v): v is { acc: number; n: number } => !!v && v.n >= 3).map((v) => v.acc));
  return {
    n: es.length,
    nA: a.length,
    acc: mean(a.map((e) => e.acc).filter((x): x is number => x !== null)),
    blunders: mean(blunders),
    score: es.length ? (100 * es.reduce((s, e) => s + e.score, 0)) / es.length : null,
    opening: phaseAcc('opening'),
    middlegame: phaseAcc('middlegame'),
    endgame: phaseAcc('endgame'),
  };
}

/** What's getting better (or not): last N games vs the N before, and last 30 days vs the 30 before. */
export function improvement(s: ProfileStats, now = Date.now()): Improvement[] {
  const out: Improvement[] = [];
  const es = s.entries;
  const n = Math.min(25, Math.floor(es.length / 2));
  if (n >= MIN_GAMES) out.push(compare(`Your last ${n} games vs the ${n} before`, es.slice(-2 * n, -n), es.slice(-n)));
  const DAY = 86_400_000;
  const recent = es.filter((e) => e.game.createdAt > now - 30 * DAY);
  const prior = es.filter((e) => e.game.createdAt <= now - 30 * DAY && e.game.createdAt > now - 60 * DAY);
  if (recent.length >= MIN_GAMES && prior.length >= MIN_GAMES) out.push(compare('This month vs the month before', prior, recent));
  return out;
}

function compare(basis: string, before: GameEntry[], after: GameEntry[]): Improvement {
  const b = windowStats(before);
  const a = windowStats(after);
  const items: ImprovementItem[] = [];
  const add = (label: string, x: number | null, y: number | null, unit: string, higherBetter: boolean, minDelta: number, fmt = (v: number) => `${r(v)}${unit}`) => {
    if (x === null || y === null) return;
    const d = y - x;
    const better = Math.abs(d) < minDelta ? null : higherBetter ? d > 0 : d < 0;
    const text =
      better === null
        ? `${label} is steady at about ${fmt(y)}.`
        : better
          ? `${label} improved from ${fmt(x)} to ${fmt(y)}. Nice work.`
          : `${label} slipped from ${fmt(x)} to ${fmt(y)} — worth a look.`;
    items.push({ label, before: fmt(x), after: fmt(y), better, text });
  };
  add('Accuracy', b.acc, a.acc, '%', true, 2);
  add('Blunders per game', b.blunders, a.blunders, '', false, 0.2, (v) => v.toFixed(1));
  add('Score', b.score, a.score, '%', true, 8);
  add('Opening accuracy', b.opening, a.opening, '%', true, 3);
  add('Middlegame accuracy', b.middlegame, a.middlegame, '%', true, 3);
  add('Endgame accuracy', b.endgame, a.endgame, '%', true, 3);
  return { basis, items };
}

export function personalityName(id: PersonalityId): string {
  return personality(id).name;
}
