import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { GameAnalysis } from '../../analysis/analyzeGame';
import type { GameRecord } from '../../game/types';
import { getTimeControl } from '../../core/timeControl';
import { botRating } from '../../bots/roster';
import { computeRatings } from '../../profile/ratings';
import { computeSkills, SKILL_INFO, SKILL_ORDER } from '../../profile/skills';
import { baseRating, getPlacement, newPlacement, nextGame, PLACEMENT_GAMES, PLACEMENT_PLAN, rungForRating, savePlacement, type PlacementState } from '../../placement/placement';
import { DEFAULT_PROGRESS, getProgress, unlockUpTo } from '../../ladder/progress';
import { ROSTER } from '../../bots/roster';
import { useSettings } from '../settings';
import { startGame } from '../gameFlow';
import { navigate } from '../router';
import { Portrait } from '../pixel/Portrait';
import { botPortrait, getAvatar } from '../pixel/avatars';
import { SkillBars } from '../components/SkillBars';

const LEVELS = [
  { label: 'New to chess', target: 900 },
  { label: 'Casual player', target: 1250 },
  { label: 'Club player', target: 1600 },
  { label: 'Strong player', target: 2000 },
] as const;

/** Rough wall-clock minutes for a time control (both clocks, ~40 moves). */
function minutesFor(tcId: string): number {
  const tc = getTimeControl(tcId);
  return Math.round(((2 * tc.base + 80 * tc.inc) / 60) * 0.75);
}

export default function PlacementScreen() {
  const state = useLiveQuery(() => getPlacement(), []);
  const games = useLiveQuery(() => db.games.where('mode').equals('placement').toArray(), []);
  const allGames = useLiveQuery(() => db.games.toArray(), []);
  const stored = useLiveQuery(() => db.analyses.toArray(), []);
  if (state === undefined || !games || !allGames || !stored) return null;
  if (!state) return <Intro />;
  const byId = new Map<number, GameRecord>(games.map((g) => [g.id!, g]));
  const analyses = new Map<number, GameAnalysis>(stored.map((s) => [s.gameId, s.data as GameAnalysis]));
  const testGames = state.games.map((p) => byId.get(p.gameId)).filter((g): g is GameRecord => !!g);
  if (state.finishedAt) return <Results state={state} testGames={testGames} allGames={allGames} analyses={analyses} />;
  return <InProgress state={state} testGames={testGames} allGames={allGames} analyses={analyses} />;
}

function Intro() {
  const { settings } = useSettings();
  const [level, setLevel] = useState<number>(1);
  const total = PLACEMENT_PLAN.reduce((s, t) => s + minutesFor(t), 0);
  const start = async () => {
    await savePlacement(newPlacement(LEVELS[level]!.target));
    window.scrollTo(0, 0);
  };
  const avatar = getAvatar(settings.avatarId);
  return (
    <div className="screen narrow">
      <button className="btn small" onClick={() => navigate('/play')}>
        ← Play
      </button>
      <div className="card placement-hero">
        <Portrait spec={avatar.portrait} size={64} ring={avatar.pieceHue} />
        <div>
          <h1>Placement test</h1>
          <p>
            {PLACEMENT_GAMES} games against bots that adjust to you — win and the next one is tougher, lose and it eases off. At the end you get a base rating and a 1–100 score for each part of your
            game.
          </p>
        </div>
      </div>
      <section className="card">
        <h2>What it measures</h2>
        <ul className="skill-list">
          {SKILL_ORDER.map((id) => (
            <li key={id}>
              <strong>{SKILL_INFO[id].label}</strong> — <span className="muted">{SKILL_INFO[id].what}</span>
            </li>
          ))}
          <li>
            <strong>Opening variety</strong> — <span className="muted">a style dial: how often you change your first moves.</span>
          </li>
        </ul>
      </section>
      <section className="card">
        <h2>The games</h2>
        <p className="muted small">
          6 rapid, 10 blitz and 4 bullet games, colours alternating, against a different style of bot each time. About {total >= 90 ? `${Math.round(total / 30) / 2} hours` : `${Math.round(total / 10) * 10} minutes`} in total — take a break whenever you like; your
          place is saved.
        </p>
        <div className="slot-grid">
          {PLACEMENT_PLAN.map((t, i) => (
            <div key={i} className={`slot cat-${getTimeControl(t).category}`}>
              <span className="slot-n">{i + 1}</span>
              <span className="slot-tc">{getTimeControl(t).label}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="card">
        <h2>Where should we start?</h2>
        <div className="chips">
          {LEVELS.map((l, i) => (
            <button key={l.label} className={`chip${level === i ? ' selected' : ''}`} onClick={() => setLevel(i)}>
              {l.label}
            </button>
          ))}
        </div>
        <p className="muted small">Only sets the first opponent. The test finds your level either way.</p>
      </section>
      <button className="btn primary block" onClick={() => void start()}>
        Start the placement test
      </button>
    </div>
  );
}

function SlotGrid({ state }: { state: PlacementState }) {
  return (
    <div className="slot-grid">
      {PLACEMENT_PLAN.map((t, i) => {
        const g = state.games[i];
        const cls = g ? (g.score === 1 ? 'won' : g.score === 0 ? 'lost' : 'drawn') : i === state.games.length ? 'next' : '';
        return (
          <div key={i} className={`slot cat-${getTimeControl(t).category} ${cls}`} title={g ? `${getTimeControl(t).label} vs ${ROSTER.find((b) => b.id === g.botId)?.name ?? g.botId}` : getTimeControl(t).label}>
            <span className="slot-n">{i + 1}</span>
            <span className="slot-tc">{g ? (g.score === 1 ? 'Win' : g.score === 0 ? 'Loss' : 'Draw') : getTimeControl(t).label}</span>
          </div>
        );
      })}
    </div>
  );
}

function InProgress({ state, testGames, allGames, analyses }: { state: PlacementState; testGames: GameRecord[]; allGames: GameRecord[]; analyses: Map<number, GameAnalysis> }) {
  const { settings } = useSettings();
  const next = nextGame(state)!;
  const [confirmQuit, setConfirmQuit] = useState(false);
  const report = useMemo(() => computeSkills(testGames, analyses, PLACEMENT_GAMES, undefined, baseRating(computeRatings(allGames, analyses))?.mostLikely ?? null), [testGames, allGames, analyses]);
  const analysed = testGames.filter((g) => analyses.has(g.id!)).length;
  const tc = getTimeControl(next.tcId);
  const play = () => {
    startGame({ opponentId: next.bot.id, tcId: next.tcId, color: next.color, mode: 'placement', playerName: settings.playerName, sound: settings.sound });
    navigate('/play');
  };
  return (
    <div className="screen narrow">
      <button className="btn small" onClick={() => navigate('/play')}>
        ← Play
      </button>
      <h1>Placement test</h1>
      <div className="progress-line">
        <div className="progress">
          <div className="progress-bar" style={{ width: `${(100 * state.games.length) / PLACEMENT_GAMES}%` }} />
        </div>
        <span className="muted small">
          {state.games.length} of {PLACEMENT_GAMES} played
        </span>
      </div>
      <section className="card next-game">
        <Portrait spec={botPortrait(next.bot)} size={64} />
        <div className="next-info">
          <div className="muted small">Game {next.index + 1}</div>
          <div className="next-name">{next.bot.name}</div>
          <div className="muted small">
            {tc.label} {tc.category} · you play {next.color === 'w' ? 'White' : 'Black'} · ~{Math.round(botRating(next.bot, 'blitz').rating / 10) * 10}
          </div>
        </div>
        <button className="btn primary" onClick={play}>
          {next.index === 0 ? "Let's go" : 'Play'}
        </button>
      </section>
      <section className="card">
        <SlotGrid state={state} />
      </section>
      <section className="card">
        <h2>Your skills so far</h2>
        {state.games.length === 0 ? (
          <p className="muted">Scores appear after your first analysed game and firm up as you go.</p>
        ) : (
          <>
            <p className="muted small">
              Provisional, from {analysed} analysed game{analysed === 1 ? '' : 's'}
              {analysed < testGames.length ? ` (${testGames.length - analysed} still being analysed)` : ''}.
            </p>
            <SkillBars report={report} compact={state.games.length < 6} />
          </>
        )}
      </section>
      <div className="btn-row">
        {confirmQuit ? (
          <>
            <button className="btn danger" onClick={() => void savePlacement(null)}>
              Yes, abandon the test
            </button>
            <button className="btn" onClick={() => setConfirmQuit(false)}>
              Keep going
            </button>
          </>
        ) : (
          <button className="btn small" onClick={() => setConfirmQuit(true)}>
            Abandon test
          </button>
        )}
      </div>
      <p className="muted small">Placement games count toward your profile and rating, not your ladder progress. Abandoning keeps the games you've played.</p>
    </div>
  );
}

function Results({ state, testGames, allGames, analyses }: { state: PlacementState; testGames: GameRecord[]; allGames: GameRecord[]; analyses: Map<number, GameAnalysis> }) {
  const progress = useLiveQuery(() => getProgress(), []) ?? DEFAULT_PROGRESS;
  const [confirmRetake, setConfirmRetake] = useState(false);
  const ratings = useMemo(() => computeRatings(allGames, analyses), [allGames, analyses]);
  const base = baseRating(ratings);
  const report = useMemo(() => computeSkills(testGames, analyses, PLACEMENT_GAMES, undefined, base?.mostLikely ?? null), [testGames, analyses, base?.mostLikely]);
  const analysed = testGames.filter((g) => analyses.has(g.id!)).length;
  const pts = state.games.reduce((s, g) => s + g.score, 0);
  const jump = base ? rungForRating(base.mostLikely) : 0;
  const scored = report.skills.filter((s) => s.score !== null && s.confident).sort((a, b) => b.score! - a.score!);
  const clearGap = scored.length >= 2 && scored[0]!.score! - scored.at(-1)!.score! > (scored[0]!.plusMinus ?? 0) + (scored.at(-1)!.plusMinus ?? 0);
  return (
    <div className="screen narrow">
      <div className="card placement-result">
        <div className="muted small">Placement complete · {pts} / {PLACEMENT_GAMES} points</div>
        {base ? (
          <>
            <div className="base-rating">{base.mostLikely}</div>
            <div className="muted">
              Lichess (80% range {base.low}–{base.high}) · ≈ {base.chesscom} Chess.com blitz
            </div>
          </>
        ) : (
          <p>Not enough rated games for a rating yet.</p>
        )}
        <div className="cat-ratings">
          {(['bullet', 'blitz', 'rapid'] as const).map((c) => {
            const e = ratings[c].current;
            return (
              <div key={c} className="cat-rating">
                <span className="muted small">{c[0]!.toUpperCase() + c.slice(1)}</span>
                <strong>{e ? e.mostLikely : '—'}</strong>
                {e && <span className="muted small">≈ {e.chesscom.mostLikely} CC</span>}
              </div>
            );
          })}
        </div>
      </div>
      {scored.length >= 2 &&
        (clearGap ? (
          <section className="card strengths">
            <div>
              <div className="muted small">Strongest</div>
              <strong>{SKILL_INFO[scored[0]!.id].label}</strong>
            </div>
            <div>
              <div className="muted small">Most room to grow</div>
              <strong>{SKILL_INFO[scored.at(-1)!.id].label}</strong>
            </div>
          </section>
        ) : (
          <section className="card">
            <p className="muted small" style={{ margin: 0 }}>
              Your skills are even so far: no gap between them is bigger than the uncertainty yet. Keep playing and the Profile will show where you're stronger or weaker.
            </p>
          </section>
        ))}
      <section className="card">
        <h2>Your skills</h2>
        {analysed < testGames.length && <p className="muted small">{testGames.length - analysed} game(s) still being analysed — scores will update.</p>}
        <SkillBars report={report} />
        <p className="muted small">These are your baseline. Your Profile keeps them up to date from your last 40 games as you play.</p>
      </section>
      {base && jump > progress.highestUnlocked && (
        <section className="card">
          <h2>Skip ahead?</h2>
          <p className="muted small">
            Based on your result you can start the ladder at <strong>{ROSTER[jump]!.name}</strong> (rung {jump + 1}). Earlier rungs stay open to play any time.
          </p>
          <button className="btn primary" onClick={() => void unlockUpTo(jump).then(() => navigate('/'))}>
            Jump to rung {jump + 1}
          </button>
        </section>
      )}
      <div className="btn-row">
        <button className="btn" onClick={() => navigate('/profile')}>
          Open profile
        </button>
        {confirmRetake ? (
          <>
            <button className="btn danger" onClick={() => void savePlacement(newPlacement(base?.mostLikely ?? 1400))}>
              Start a new test
            </button>
            <button className="btn" onClick={() => setConfirmRetake(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button className="btn" onClick={() => setConfirmRetake(true)}>
            Retake test
          </button>
        )}
      </div>
    </div>
  );
}
