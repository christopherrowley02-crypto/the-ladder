import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts';
import { db } from '../../db/db';
import type { GameAnalysis } from '../../analysis/analyzeGame';
import type { GameRecord } from '../../game/types';
import { computeRatings, type CategoryRating } from '../../profile/ratings';
import { computeStats, MIN_GAMES, type ProfileStats, type WDL } from '../../profile/stats';
import { improvement, insights } from '../../profile/insights';
import { RATED_CATEGORIES, type RatedCategory } from '../../core/timeControl';
import { QUALITY_MODEL } from '../../profile/qualityModel';
import { CONVERSION_SOURCE } from '../../profile/conversion';
import { CALIBRATION_FLOOR } from '../../profile/combine';
import { isCalibrated } from '../../bots/roster';
import { personality, type PersonalityId } from '../../bots/personalities';
import { PATTERN_INFO } from '../../analysis/patterns/info';
import type { PatternId } from '../../analysis/patterns';
import { useChartColors } from '../useChartColors';
import { navigate } from '../router';
import { computeSkills, type SkillReport } from '../../profile/skills';
import { SkillBars } from '../components/SkillBars';
import { EmptyState } from '../components/EmptyState';
import { baseRating, getPlacement } from '../../placement/placement';

const r = Math.round;

export default function ProfileScreen() {
  const games = useLiveQuery(() => db.games.toArray(), []);
  const stored = useLiveQuery(() => db.analyses.toArray(), []);
  const data = useMemo(() => {
    if (!games || !stored) return null;
    const analyses = new Map<number, GameAnalysis>(stored.map((s) => [s.gameId, s.data as GameAnalysis]));
    const ratings = computeRatings(games, analyses);
    const overall = baseRating(ratings)?.mostLikely ?? null;
    return { ratings, stats: computeStats(games, analyses), skills: computeSkills(games, analyses, 40, undefined, overall), overall, analyses };
  }, [games, stored]);
  if (!data) return null;
  const { ratings, stats, skills, analyses, overall } = data;

  if (stats.total === 0)
    return (
      <div className="screen narrow">
        <h1>You as a player</h1>
        <EmptyState
          title="Nothing to show yet"
          actions={
            <>
              <button className="btn primary" onClick={() => navigate('/placement')}>
                Take the placement test
              </button>
              <button className="btn" onClick={() => navigate('/')}>
                Climb the ladder
              </button>
            </>
          }
        >
          Every game you finish teaches this page something: your rating, your skills from 1 to 100, openings, style, strengths and what to work on. The placement test is the quickest way to
          fill it in.
        </EmptyState>
      </div>
    );

  const ins = insights(stats);
  const imp = improvement(stats);
  return (
    <div className="screen profile">
      <h1>You as a player</h1>
      <RatingHero ratings={ratings} />
      <SkillsSection report={skills} games={games ?? []} analyses={analyses} overall={overall} />
      <div className="profile-grid">
        <section className="card">
          <h2>Strengths & weaknesses</h2>
          {ins.length === 0 ? (
            <p className="muted">Still learning about you — claims appear once there are at least {MIN_GAMES} games behind them ({stats.analysed} analysed so far).</p>
          ) : (
            <>
              <InsightList title="Strengths" items={ins.filter((i) => i.kind === 'strength')} />
              <InsightList title="To work on" items={ins.filter((i) => i.kind === 'weakness')} />
            </>
          )}
        </section>
        <section className="card">
          <h2>Improvement</h2>
          {imp.length === 0 ? (
            <p className="muted">Needs at least {MIN_GAMES * 2} games to compare two periods ({stats.total} so far).</p>
          ) : (
            imp.map((i) => (
              <div key={i.basis} className="imp-block">
                <div className="muted small">{i.basis}</div>
                <ul className="imp-list">
                  {i.items.map((it) => (
                    <li key={it.label} className={it.better === null ? '' : it.better ? 'up' : 'down'}>
                      <span aria-hidden>{it.better === null ? '→' : it.better ? '▲' : '▼'}</span> {it.text}
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>
        <AccuracySection stats={stats} />
        <OpeningsSection stats={stats} />
        <StyleSection stats={stats} />
        <TimeSection stats={stats} />
        <ResultsSection stats={stats} />
        <PatternsSection stats={stats} />
      </div>
      <button className="btn block" onClick={() => navigate('/history')}>
        All games ({stats.total})
      </button>
    </div>
  );
}

function InsightList({ title, items }: { title: string; items: ReturnType<typeof insights> }) {
  if (!items.length) return null;
  return (
    <>
      <h3>{title}</h3>
      <ul className="insights">
        {items.slice(0, 5).map((i, k) => (
          <li key={k} className={i.kind}>
            {i.text}{' '}
            <span className="muted small">
              ({i.evidence}
              {i.filter && (
                <>
                  {' · '}
                  <button className="link" onClick={() => navigate(`/history?${i.filter}`)}>
                    see games
                  </button>
                </>
              )}
              )
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function RatingHero({ ratings }: { ratings: Record<RatedCategory, CategoryRating> }) {
  const withData = RATED_CATEGORIES.filter((c) => ratings[c].current);
  const defaultCat = [...withData].sort((a, b) => (ratings[b].current?.ratedGames ?? 0) - (ratings[a].current?.ratedGames ?? 0))[0] ?? 'blitz';
  const [cat, setCat] = useState<RatedCategory>(defaultCat);
  const [scale, setScale] = useState<'lichess' | 'chesscom'>('lichess');
  const cr = ratings[cat];
  const e = cr.current;
  const c = useChartColors();
  const series = cr.history.map((h, i) => {
    const est = h.estimate;
    const v = scale === 'lichess' ? est : { ...est.chesscom };
    return { i: i + 1, mid: v.mostLikely, band: [v.low, v.high] as [number, number] };
  });
  return (
    <section className="card rating-hero">
      <div className="hero-top">
        <h2>Estimated online rating</h2>
        <div className="chips">
          {RATED_CATEGORIES.map((k) => (
            <button key={k} className={`chip${k === cat ? ' selected' : ''}`} onClick={() => setCat(k)}>
              {k[0]!.toUpperCase() + k.slice(1)}
              {ratings[k].current ? ` · ${ratings[k].current!.ratedGames}` : ''}
            </button>
          ))}
        </div>
      </div>
      {!e ? (
        <p className="muted">No rated {cat} games yet. Timed games against ladder bots count (untimed games don't).</p>
      ) : (
        <>
          <div className="rating-pair">
            <div className={`rating-block${scale === 'lichess' ? ' active' : ''}`} onClick={() => setScale('lichess')}>
              <div className="muted small">Lichess {cat}</div>
              <div className="rating-big">~{e.mostLikely}</div>
              <div className="rating-range">
                {e.low}–{e.high}
              </div>
            </div>
            <div className={`rating-block${scale === 'chesscom' ? ' active' : ''}`} onClick={() => setScale('chesscom')}>
              <div className="muted small">Chess.com {cat}</div>
              <div className="rating-big">~{e.chesscom.mostLikely}</div>
              <div className="rating-range">
                {e.chesscom.low}–{e.chesscom.high}
                {e.chesscom.extrapolated ? '*' : ''}
              </div>
            </div>
          </div>
          <p className="small">
            Most likely ~{e.mostLikely} on Lichess (80% range {e.low}–{e.high}), based on {e.ratedGames} rated game{e.ratedGames === 1 ? '' : 's'}
            {e.quality ? ` and the move quality of ${e.quality.games}` : ''}.
            {e.provisional && ' Still a first impression — the range narrows as you play.'}
            {e.chesscom.extrapolated && ' *Below the range of the conversion data; extrapolated.'}
            {!isCalibrated() && ' Bot ratings are not yet calibrated, so treat this as a rough guide.'}
          </p>
          {series.length >= 2 && (
            <div role="img" aria-label={`Estimated ${cat} rating after each rated game, with its 80% range`}>
              <ResponsiveContainer width="100%" height={170}>
                <ComposedChart data={series} margin={{ top: 6, right: 8, bottom: 0, left: -6 }}>
                  <CartesianGrid stroke={c.grid} vertical={false} />
                  <XAxis dataKey="i" tick={{ fill: c.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={['auto', 'auto']} tick={{ fill: c.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
                  <Area dataKey="band" stroke="none" fill={c.pos} fillOpacity={0.15} isAnimationActive={false} />
                  <Line dataKey="mid" stroke={c.pos} strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Tooltip
                    cursor={{ stroke: c.axis }}
                    content={({ active, payload }) => {
                      const p = payload?.[0]?.payload as (typeof series)[number] | undefined;
                      if (!active || !p) return null;
                      return (
                        <div className="chart-tip">
                          <div className="chart-tip-title">After game {p.i}</div>
                          <div>
                            ~{p.mid} ({p.band[0]}–{p.band[1]})
                          </div>
                        </div>
                      );
                    }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
              <div className="muted small">Line: most likely · shaded: 80% range · x-axis: rated {cat} games</div>
            </div>
          )}
        </>
      )}
      <HowCalculated cr={cr} />
    </section>
  );
}

function HowCalculated({ cr }: { cr: CategoryRating }) {
  const e = cr.current;
  const qm = QUALITY_MODEL.categories[cr.cat];
  return (
    <details className="how">
      <summary>How is this calculated?</summary>
      <div className="small">
        <p>
          <strong>It's an estimate, not a rating you earned online.</strong> Two independent signals are combined:
        </p>
        <ol>
          <li>
            <strong>Results.</strong> A Glicko-2 rating from your timed games against the ladder bots, whose ratings were measured by calibration (bots against each other, anchored to real
            Lichess players' move quality). {e?.glicko ? `Currently ${r(e.glicko.rating)} ± ${r(e.glicko.rd)} (RD).` : ''}
          </li>
          <li>
            <strong>Play quality.</strong> Your move accuracy in positions that were still contested (not already won or lost), compared with {qm ? `${qm.n} real ${cr.cat} game-sides` : 'real games'} from
            Lichess players of known rating, analysed with exactly the same engine settings as your games.{' '}
            {e?.quality ? `Currently ${r(e.quality.rating)} ± ${r(e.quality.se)} from ${e.quality.games} games.` : qm ? '' : ' (No quality model for this time control yet.)'} One game says
            little — move quality varies a lot from game to game — so this signal only gains weight over many games.
          </li>
        </ol>
        <p>
          They're averaged with weights by their certainty, plus ±{CALIBRATION_FLOOR} for uncertainty in the bots' own ratings. The range shown is where your rating most likely lies (80%); it
          narrows as you play. Untimed games never count.
        </p>
        <p>
          Chess.com numbers are converted from the Lichess estimate using {CONVERSION_SOURCE}. The two sites use different pools, and Lichess runs higher at lower levels, so the conversion
          itself is approximate (±70–135 points).
        </p>
      </div>
    </details>
  );
}

function AccuracySection({ stats }: { stats: ProfileStats }) {
  const c = useChartColors();
  const s = stats.accuracy.series;
  const rolling = s.map((_p, i) => {
    const win = s.slice(Math.max(0, i - 9), i + 1);
    return { i: i + 1, avg: win.reduce((a, x) => a + x.acc, 0) / win.length };
  });
  const ph = stats.accuracy.phase;
  return (
    <section className="card">
      <h2>Accuracy</h2>
      {s.length === 0 ? (
        <p className="muted">Appears once games are analysed.</p>
      ) : (
        <>
          <div className="tiles">
            <Tile label="Last 10" value={stats.accuracy.rolling.last10} n={Math.min(10, s.length)} />
            <Tile label="Last 25" value={stats.accuracy.rolling.last25} n={Math.min(25, s.length)} />
            <Tile label="Last 50" value={stats.accuracy.rolling.last50} n={Math.min(50, s.length)} />
          </div>
          {rolling.length >= 3 && (
            <div role="img" aria-label="Rolling 10-game average accuracy">
              <ResponsiveContainer width="100%" height={130}>
                <ComposedChart data={rolling} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
                  <CartesianGrid stroke={c.grid} vertical={false} />
                  <XAxis dataKey="i" tick={{ fill: c.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={['auto', 'auto']} tick={{ fill: c.axis, fontSize: 11 }} tickFormatter={(v) => `${r(v)}%`} axisLine={false} tickLine={false} />
                  <Line dataKey="avg" stroke={c.pos} strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Tooltip cursor={{ stroke: c.axis }} formatter={(v) => [`${r(Number(v))}%`, 'Rolling 10-game accuracy']} labelFormatter={(l) => `Game ${l}`} contentStyle={{ background: 'var(--bg-elev2)', border: '1px solid var(--line)', borderRadius: 8 }} />
                </ComposedChart>
              </ResponsiveContainer>
              <div className="muted small">Rolling 10-game average accuracy by analysed game</div>
            </div>
          )}
          <h3>By phase</h3>
          <div className="tiles">
            {(['opening', 'middlegame', 'endgame'] as const).map((p) => (
              <Tile key={p} label={p[0]!.toUpperCase() + p.slice(1)} value={ph[p].acc} n={ph[p].games} unit="games" />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function Tile({ label, value, n, unit = 'games', fmt = (v: number) => `${r(v)}%` }: { label: string; value: number | null; n: number; unit?: string; fmt?: (v: number) => string }) {
  return (
    <div className="tile">
      <div className="muted small">{label}</div>
      <div className="tile-num">{value === null ? '—' : fmt(value)}</div>
      <div className="muted small">
        n = {n} {unit}
      </div>
    </div>
  );
}

function wdlText(x: WDL) {
  return `${x.w}W ${x.d}D ${x.l}L`;
}

function OpeningsSection({ stats }: { stats: ProfileStats }) {
  const ranked = [...stats.openings.w, ...stats.openings.b].filter((o) => o.n >= 3);
  const best = [...ranked].sort((a, b) => b.score - a.score)[0];
  const worst = [...ranked].sort((a, b) => a.score - b.score)[0];
  return (
    <section className="card">
      <h2>Openings</h2>
      {(['w', 'b'] as const).map((color) => (
        <div key={color}>
          <h3>As {color === 'w' ? 'White' : 'Black'}</h3>
          {stats.openings[color].length === 0 ? (
            <p className="muted small">No analysed games yet.</p>
          ) : (
            <table className="stat-table">
              <thead>
                <tr>
                  <th>Opening</th>
                  <th>Games</th>
                  <th>Score</th>
                  <th>Acc.</th>
                </tr>
              </thead>
              <tbody>
                {stats.openings[color].slice(0, 6).map((o) => (
                  <tr key={o.family}>
                    <td>
                      <button className="link" onClick={() => navigate(`/history?opening=${encodeURIComponent(o.family)}`)}>
                        {o.family}
                      </button>
                      <div className="muted small">{o.lines[0]?.name !== o.family ? o.lines[0]?.name : o.eco}</div>
                    </td>
                    <td>{o.n}</td>
                    <td title={wdlText(o)}>{r(o.score)}%</td>
                    <td>{o.acc !== null ? `${r(o.acc)}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ))}
      {best && worst && best !== worst && (
        <p className="small">
          Best results: <strong>{best.family}</strong> ({r(best.score)}% in {best.n} games). Toughest: <strong>{worst.family}</strong> ({r(worst.score)}% in {worst.n} games).
        </p>
      )}
      {ranked.length < 2 && <p className="muted small">Best/worst openings appear once an opening has 3+ games.</p>}
    </section>
  );
}

function StyleSection({ stats }: { stats: ProfileStats }) {
  const s = stats.style;
  if (s.games < MIN_GAMES)
    return (
      <section className="card">
        <h2>Style</h2>
        <p className="muted">Still learning about you — your style profile appears after {MIN_GAMES} analysed games ({s.games} so far).</p>
      </section>
    );
  const sharpPct = r(s.sharpShare * 100);
  return (
    <section className="card">
      <h2>Style</h2>
      <div className="tiles">
        <Tile label="Checks / game" value={s.checksPerGame} n={s.games} fmt={(v) => v.toFixed(1)} />
        <Tile label="Sacrifices / game" value={s.sacrificesPerGame} n={s.games} fmt={(v) => v.toFixed(2)} />
        <Tile label="Creative / game" value={s.creativePerGame} n={s.games} fmt={(v) => v.toFixed(2)} />
        <Tile label="Captures / move" value={s.capturesPerMove} n={s.games} fmt={(v) => v.toFixed(2)} />
        <Tile label="Pawn storms / game" value={s.pawnStormsPerGame} n={s.games} fmt={(v) => v.toFixed(1)} />
        <Tile label="Queen trades" value={(100 * s.queenTradeGames) / s.games} n={s.games} />
      </div>
      <p className="small">
        You castled in {r((100 * s.castledGames) / s.games)}% of games{s.avgCastleMove !== null ? `, on average on move ${s.avgCastleMove.toFixed(0)}` : ''} ({s.kingside} kingside, {s.queenside}{' '}
        queenside). {sharpPct}% of your games were sharp (lots of checks and captures).{' '}
        {sharpPct >= 55 ? 'You like tactical, open fights.' : sharpPct <= 30 ? 'You tend toward quieter, positional games.' : 'Your games are a mix of sharp and quiet.'}
      </p>
    </section>
  );
}

function TimeSection({ stats }: { stats: ProfileStats }) {
  const cats = (['bullet', 'blitz', 'rapid'] as const).filter((c) => stats.time[c]);
  return (
    <section className="card">
      <h2>Time habits</h2>
      {cats.length === 0 && <p className="muted">Play timed games to see time habits (untimed games don't count).</p>}
      {cats.length > 0 && (
        <table className="stat-table">
          <thead>
            <tr>
              <th></th>
              {cats.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Games</td>
              {cats.map((c) => (
                <td key={c}>{stats.time[c]!.games}</td>
              ))}
            </tr>
            <tr>
              <td>Per move</td>
              {cats.map((c) => (
                <td key={c}>{stats.time[c]!.avgMoveSec.toFixed(1)}s</td>
              ))}
            </tr>
            <tr>
              <td>Per game</td>
              {cats.map((c) => (
                <td key={c}>{stats.time[c]!.avgGameMin.toFixed(1)} min</td>
              ))}
            </tr>
            {(['opening', 'middlegame', 'endgame'] as const).map((p) => (
              <tr key={p}>
                <td>{p}</td>
                {cats.map((c) => (
                  <td key={c}>{stats.time[c]!.phaseSec[p] !== undefined ? `${stats.time[c]!.phaseSec[p]!.toFixed(1)}s` : '—'}</td>
                ))}
              </tr>
            ))}
            <tr>
              <td>Time trouble</td>
              {cats.map((c) => (
                <td key={c}>{r((100 * stats.time[c]!.troubleGames) / stats.time[c]!.games)}% of games</td>
              ))}
            </tr>
            <tr>
              <td>Accuracy fast / slow</td>
              {cats.map((c) => {
                const t = stats.time[c]!;
                return (
                  <td key={c}>
                    {t.fastAcc !== null ? `${r(t.fastAcc)}%` : '—'} / {t.slowAcc !== null ? `${r(t.slowAcc)}%` : '—'}
                    <div className="muted small">
                      n={t.fastN}/{t.slowN} moves
                    </div>
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      )}
    </section>
  );
}

function ResultsSection({ stats }: { stats: ProfileStats }) {
  const res = stats.results;
  const row = (label: string, x: WDL | undefined, onClick?: () => void) =>
    x && x.n > 0 ? (
      <tr key={label}>
        <td>{onClick ? <button className="link" onClick={onClick}>{label}</button> : label}</td>
        <td>{x.n}</td>
        <td>{wdlText(x)}</td>
        <td>{r(x.score)}%</td>
      </tr>
    ) : null;
  return (
    <section className="card">
      <h2>Results</h2>
      <table className="stat-table">
        <thead>
          <tr>
            <th></th>
            <th>Games</th>
            <th>W/D/L</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {row('Overall', res.overall)}
          {row('As White', res.byColor.w, () => navigate('/history?color=w'))}
          {row('As Black', res.byColor.b, () => navigate('/history?color=b'))}
          {(['bullet', 'blitz', 'rapid', 'untimed'] as const).map((c) => row(c[0]!.toUpperCase() + c.slice(1), res.byCategory[c], () => navigate(`/history?cat=${c}`)))}
          {(Object.keys(res.byPersonality) as PersonalityId[]).map((p) => row(`vs ${personality(p).name}`, res.byPersonality[p], () => navigate(`/history?style=${p}`)))}
          {row('Short (< 30 moves)', res.byLength.short)}
          {row('Medium (30–50)', res.byLength.medium)}
          {row('Long (> 50)', res.byLength.long)}
          {row('Sharp games', res.bySharpness.sharp)}
          {row('Quiet games', res.bySharpness.quiet)}
        </tbody>
      </table>
    </section>
  );
}

function PatternsSection({ stats }: { stats: ProfileStats }) {
  const entries = Object.entries(stats.patterns) as Array<[PatternId, { games: number; pct: number }]>;
  return (
    <section className="card">
      <h2>Recurring patterns</h2>
      {entries.length === 0 ? (
        <p className="muted">None detected yet.</p>
      ) : (
        <ul className="pattern-list">
          {entries
            .sort((a, b) => b[1].games - a[1].games)
            .map(([id, v]) => (
              <li key={id} className={PATTERN_INFO[id].positive ? 'pos' : 'neg'}>
                <button className="link" onClick={() => navigate(`/history?pattern=${id}`)}>
                  {PATTERN_INFO[id].label}
                </button>{' '}
                — {v.games} game{v.games === 1 ? '' : 's'} ({r(v.pct)}% of analysed)
              </li>
            ))}
        </ul>
      )}
      {stats.errorsPerGame && (
        <p className="small">
          Per game: {stats.errorsPerGame.blunders.toFixed(1)} blunders, {stats.errorsPerGame.mistakes.toFixed(1)} mistakes, {stats.errorsPerGame.inaccuracies.toFixed(1)} inaccuracies (n ={' '}
          {stats.analysed}).
        </p>
      )}
    </section>
  );
}

function SkillsSection({ report, games, analyses, overall }: { report: SkillReport; games: GameRecord[]; analyses: Map<number, GameAnalysis>; overall: number | null }) {
  const placement = useLiveQuery(() => getPlacement(), []);
  const baseline = useMemo(() => {
    if (!placement?.finishedAt) return null;
    const ids = new Set(placement.games.map((g) => g.gameId));
    return computeSkills(
      games.filter((g) => g.id !== undefined && ids.has(g.id)),
      analyses,
      placement.games.length,
      undefined,
      overall,
    );
  }, [placement, games, analyses, overall]);
  return (
    <section className="card skills-card">
      <div className="section-head">
        <h2>Skills</h2>
        <button className="btn small" onClick={() => navigate('/placement')}>
          {placement?.finishedAt ? 'Placement results' : placement ? 'Continue placement' : 'Take the placement test'}
        </button>
      </div>
      {report.games === 0 ? (
        <p className="muted">Skills appear once your games have been analysed.</p>
      ) : (
        <>
          <p className="muted small">
            1–100, from your last {report.games} analysed game{report.games === 1 ? '' : 's'}, each compared with real players analysed the same way (50 ≈ a 1600 Lichess player). Every skill starts at your overall level and moves as your games show where you're stronger or weaker.
          </p>
          <SkillBars report={report} baseline={baseline} />
          {baseline && <p className="muted small">▲▼ change since your placement test.</p>}
        </>
      )}
    </section>
  );
}
