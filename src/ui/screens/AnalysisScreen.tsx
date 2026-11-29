import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { analysisQueue } from '../../analysis/queue';
import type { CriticalMoment, GameAnalysis } from '../../analysis/analyzeGame';
import { CLASS_INFO, type MoveClass } from '../../analysis/classify';
import { Board, type BoardArrow } from '../components/Board';
import { MoveList } from '../components/MoveList';
import { EvalGraph } from '../components/EvalGraph';
import { TimeChart } from '../components/TimeChart';
import { downloadText } from '../download';
import { userScore, type GameRecord } from '../../game/types';
import { terminationText } from './PlayScreen';
import { getAnalysisEngine } from '../../engine/browserTransport';
import { scoreToCp } from '../../engine/uci';
import { winPercent } from '../../core/winprob';
import { formatClock } from '../../game/clock';
import { PATTERN_INFO } from '../../analysis/patterns/info';
import { focusPoints } from '../../analysis/focus';

const SUMMARY_ORDER: MoveClass[] = ['brilliant', 'bold', 'creative', 'best', 'good', 'book', 'inaccuracy', 'mistake', 'blunder', 'missedWin'];

export default function AnalysisScreen({ id }: { id: number }) {
  const game = useLiveQuery(() => db.games.get(id), [id]);
  const stored = useLiveQuery(() => db.analyses.get(id), [id]);
  const queue = useSyncExternalStore(analysisQueue.subscribe, analysisQueue.getSnapshot);
  const a = (stored?.data as GameAnalysis | undefined) ?? null;
  const history = useLiveQuery(async () => {
    if (!game) return [];
    const prev = await db.games.where('createdAt').below(game.createdAt).reverse().limit(10).toArray();
    const recs = await db.analyses.bulkGet(prev.map((g) => g.id!));
    return recs.filter((r): r is NonNullable<typeof r> => !!r).map((r) => r.data as GameAnalysis);
  }, [game?.id, game?.createdAt]);
  const [ply, setPly] = useState(-1);
  const [flipped, setFlipped] = useState(false);
  const [retry, setRetry] = useState<RetryState | null>(null);

  useEffect(() => {
    if (game) setPly(game.moves.length - 1);
  }, [game?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!game || retry) return;
      if (e.key === 'ArrowLeft') setPly((p) => Math.max(-1, p - 1));
      if (e.key === 'ArrowRight') setPly((p) => Math.min(game.moves.length - 1, p + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, retry]);

  if (game === undefined) return null;
  if (!game) return <div className="screen narrow">Game not found.</div>;

  const running = queue.current?.gameId === id ? queue.current : null;
  const queued = queue.pending.includes(id);
  const me = game.userColor;
  const opp = me === 'w' ? game.black : game.white;
  const s = userScore(game);
  const orientation = (me === 'w') !== flipped ? 'white' : 'black';
  const mv = ply >= 0 ? game.moves[ply] : undefined;
  const ma = ply >= 0 ? a?.moves[ply] : undefined;
  const fen = retry ? retry.moment.fenBefore : ply < 0 ? game.startFen : game.moves[ply]!.fen;
  const arrows: BoardArrow[] = [];
  if (!retry && ma && (CLASS_INFO[ma.cls].tone === 'bad' || CLASS_INFO[ma.cls].tone === 'warn')) arrows.push({ from: ma.bestUci.slice(0, 2), to: ma.bestUci.slice(2, 4), color: 'rgba(95, 208, 138, 0.85)' });
  if (retry?.status === 'revealed') arrows.push({ from: retry.moment.bestUci.slice(0, 2), to: retry.moment.bestUci.slice(2, 4), color: 'rgba(95, 208, 138, 0.85)' });

  return (
    <div className="analysis">
      <div className="card result-card analysis-head">
        <div className="result-title">
          {s === 1 ? 'Win' : s === 0 ? 'Loss' : 'Draw'} vs {opp.name}
          {opp.kind === 'bot' && <span className="muted"> ({Math.round(opp.rating)})</span>}
        </div>
        <div className="muted">
          {game.result} · {terminationText(game.termination)} · {game.tcId === 'untimed' ? 'Untimed' : game.tcId} · {new Date(game.createdAt).toLocaleDateString()}
          {game.mode === 'ladder' ? ' · Ladder' : game.mode === 'free' ? ' · Free game' : ''}
        </div>
        <AnalysisStatus game={game} running={running} queued={queued} has={!!a} />
        {a && <Summary a={a} game={game} />}
        <div className="btn-row">
          <button className="btn small" onClick={() => downloadText(`ladder-game-${game.id}.pgn`, game.pgn, 'application/x-chess-pgn')}>
            Download PGN
          </button>
        </div>
      </div>

      <div className="game-layout">
        <div className="board-col">
          <Board
            fen={fen}
            orientation={retry ? (retry.moment.ply % 2 === 0 ? 'white' : 'black') : orientation}
            userColor={retry ? (retry.moment.ply % 2 === 0 ? 'w' : 'b') : null}
            ownColor={me}
            canMove={!!retry && retry.status !== 'revealed' && retry.status !== 'correct' && !retry.checking}
            onMove={(from, to, promotion) => {
              if (!retry) return false;
              void checkAttempt(game, retry, from + to + (promotion ?? ''), setRetry);
              return true;
            }}
            lastMove={!retry && mv ? { from: mv.uci.slice(0, 2), to: mv.uci.slice(2, 4) } : null}
            arrows={arrows}
          />
          {retry ? (
            <RetryPanel retry={retry} setRetry={setRetry} />
          ) : (
            <>
              <div className="nav-row">
                <button className="btn" onClick={() => setPly(-1)} aria-label="First move">⏮</button>
                <button className="btn" onClick={() => setPly((p) => Math.max(-1, p - 1))} aria-label="Previous move">◀</button>
                <button className="btn" onClick={() => setPly((p) => Math.min(game.moves.length - 1, p + 1))} aria-label="Next move">▶</button>
                <button className="btn" onClick={() => setPly(game.moves.length - 1)} aria-label="Last move">⏭</button>
                <button className="btn" onClick={() => setFlipped((f) => !f)} aria-label="Flip board">⇅</button>
              </div>
              {ma && <MoveNote ma={ma} />}
            </>
          )}
        </div>
        <div className="side-col">
          <div className="card">
            <h2>Your winning chances</h2>
            {(a || running) && (
              <EvalGraph
                whiteWin={a?.whiteWin ?? running?.whiteWin ?? []}
                totalPositions={game.moves.length + 1}
                userColor={me}
                sans={game.moves.map((m) => m.san)}
                current={ply}
                onSelect={(p) => {
                  setRetry(null);
                  setPly(p);
                }}
                marks={a?.critical.map((c) => c.ply) ?? []}
              />
            )}
            {!a && !running && <p className="muted small">Available once the analysis has run.</p>}
            {a && (
              <details className="data-table">
                <summary>Data table</summary>
                <table>
                  <thead>
                    <tr>
                      <th>Move</th>
                      <th>Played</th>
                      <th>Class</th>
                      <th>Your chances after</th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.moves.map((m) => (
                      <tr key={m.ply}>
                        <td>{Math.floor(m.ply / 2) + 1}{m.color === 'w' ? '.' : '...'}</td>
                        <td>{m.san}</td>
                        <td>{CLASS_INFO[m.cls].label}</td>
                        <td>{Math.round(me === 'w' ? a.whiteWin[m.ply + 1]! : 100 - a.whiteWin[m.ply + 1]!)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            )}
          </div>
          <div className="card move-card">
            <MoveList
              sans={game.moves.map((m) => m.san)}
              current={retry ? -2 : ply}
              onSelect={(p) => {
                setRetry(null);
                setPly(p);
              }}
              marks={a?.moves.map((m) => ({ glyph: CLASS_INFO[m.cls].glyph, cls: `c-${m.cls}` }))}
              startsWithBlack={game.startFen.split(' ')[1] === 'b'}
            />
          </div>
        </div>
      </div>

      {a && (
        <div className="analysis-sections">
          <Focus a={a} history={history ?? []} onShow={(p) => { setRetry(null); setPly(p); }} />
          <CriticalMoments a={a} retry={retry} onRetry={(m) => setRetry({ moment: m, attempts: 0, status: 'trying', feedback: '', checking: false })} onShow={(p) => { setRetry(null); setPly(p); }} />
          <Patterns a={a} onShow={(p) => { setRetry(null); setPly(p); }} />
          <Phases a={a} />
          <OpeningReport a={a} game={game} onShow={(p) => { setRetry(null); setPly(p); }} />
          <TimeSection a={a} game={game} onShow={(p) => { setRetry(null); setPly(p); }} />
        </div>
      )}
    </div>
  );
}

function AnalysisStatus({ game, running, queued, has }: { game: GameRecord; running: { done: number; total: number; pass: string } | null; queued: boolean; has: boolean }) {
  if (running)
    return (
      <div className="progress-wrap" aria-live="polite">
        <div className="muted small">
          Analysing{running.pass === 'fast' ? ' (quick pass)' : running.pass === 'deep' ? ' (deep check of critical moments)' : ''}… {running.done}/{running.total}
        </div>
        <div className="progress">
          <div className="progress-bar" style={{ width: `${(100 * running.done) / Math.max(1, running.total)}%` }} />
        </div>
      </div>
    );
  if (queued) return <div className="muted small">Queued for analysis…</div>;
  if (!has || game.analysisStatus === 'error')
    return (
      <div className="btn-row">
        {game.analysisStatus === 'error' && <span className="muted small">Analysis failed.</span>}
        <button className="btn small primary" onClick={() => game.id !== undefined && void analysisQueue.enqueue(game.id)}>
          Analyse this game
        </button>
      </div>
    );
  return null;
}

function Summary({ a, game }: { a: GameAnalysis; game: GameRecord }) {
  const me = game.userColor;
  const oppC = me === 'w' ? 'b' : 'w';
  const opp = me === 'w' ? game.black.name : game.white.name;
  const counts = a.counts[me];
  return (
    <div className="summary">
      <div className="acc-row">
        <div className="acc-cell">
          <div className="acc-num">{a.accuracy[me] != null ? `${Math.round(a.accuracy[me]!)}%` : '—'}</div>
          <div className="muted small">Your accuracy</div>
        </div>
        <div className="acc-cell">
          <div className="acc-num muted">{a.accuracy[oppC] != null ? `${Math.round(a.accuracy[oppC]!)}%` : '—'}</div>
          <div className="muted small">{opp}</div>
        </div>
      </div>
      <div className="class-chips">
        {SUMMARY_ORDER.filter((k) => counts[k]).map((k) => (
          <span key={k} className={`class-chip tone-${CLASS_INFO[k].tone}`}>
            {CLASS_INFO[k].glyph && <b>{CLASS_INFO[k].glyph} </b>}
            {CLASS_INFO[k].label} <strong>{counts[k]}</strong>
          </span>
        ))}
      </div>
      <p className="story">{a.story}</p>
    </div>
  );
}

function MoveNote({ ma }: { ma: GameAnalysis['moves'][number] }) {
  const info = CLASS_INFO[ma.cls];
  const isErr = info.tone === 'bad' || info.tone === 'warn';
  return (
    <div className={`move-note tone-${info.tone}`}>
      <strong>
        {Math.floor(ma.ply / 2) + 1}
        {ma.color === 'w' ? '.' : '...'} {ma.san}
      </strong>{' '}
      — {info.label}
      {isErr && <> (−{Math.round(ma.loss)}%). Best was <strong>{ma.bestSan}</strong>.</>}
      {ma.cls === 'creative' && ma.unusual && <> — a sound, uncommon idea ({ma.unusual}).</>}
      {ma.cls === 'bold' && <> — material offered, and the position holds.</>}
      {ma.cls === 'brilliant' && <> — a sound sacrifice of real material.</>}
      {ma.cls === 'book' && <> — known opening theory.</>}
    </div>
  );
}

interface RetryState {
  moment: CriticalMoment;
  attempts: number;
  status: 'trying' | 'correct' | 'wrong' | 'revealed';
  feedback: string;
  checking: boolean;
}

async function checkAttempt(game: GameRecord, r: RetryState, uci: string, set: (s: RetryState | null) => void): Promise<void> {
  const m = r.moment;
  if (uci === m.bestUci) {
    set({ ...r, attempts: r.attempts + 1, status: 'correct', feedback: `Yes — ${m.bestSan} is the engine's choice.`, checking: false });
    return;
  }
  set({ ...r, checking: true, feedback: 'Checking…' });
  const res = await getAnalysisEngine().search({ fen: game.startFen, moves: game.moves.slice(0, m.ply).map((x) => x.uci), nodes: 150_000, searchmoves: [uci] });
  const top = res.lines[0];
  const win = top ? winPercent(scoreToCp(top.score)) : 0;
  const loss = Math.max(0, m.winBefore - win);
  const attempts = r.attempts + 1;
  if (loss < 3) set({ ...r, attempts, status: 'correct', feedback: `Good find — that move works too (engine's first choice was ${m.bestSan}).`, checking: false });
  else if (uci === m.playedUci) set({ ...r, attempts, status: 'wrong', feedback: "That's the move from the game. Look for something better.", checking: false });
  else set({ ...r, attempts, status: 'wrong', feedback: `Not quite — that keeps ${Math.round(win)}% (the best keeps ${Math.round(m.winBefore)}%). ${attempts >= 3 ? 'You can reveal the answer.' : 'Try again.'}`, checking: false });
}

function RetryPanel({ retry, setRetry }: { retry: RetryState; setRetry: (r: RetryState | null) => void }) {
  const m = retry.moment;
  return (
    <div className={`card retry-panel ${retry.status}`}>
      <div className="retry-title">Find a better move than {m.playedSan}</div>
      <p className="muted small">You're {m.ply % 2 === 0 ? 'White' : 'Black'}. Make a move on the board.</p>
      {retry.feedback && <p className="retry-feedback">{retry.feedback}</p>}
      {(retry.status === 'revealed' || retry.status === 'correct') && (
        <p>
          <strong>{m.bestLine.slice(0, 5).join(' ')}</strong>
          <br />
          {m.why}
        </p>
      )}
      <div className="btn-row">
        {retry.status !== 'revealed' && retry.status !== 'correct' && (
          <button className="btn small" onClick={() => setRetry({ ...retry, status: 'revealed', feedback: '' })}>
            Reveal answer
          </button>
        )}
        {retry.status === 'wrong' && (
          <button className="btn small" onClick={() => setRetry({ ...retry, status: 'trying', feedback: '' })}>
            Try again
          </button>
        )}
        <button className="btn small" onClick={() => setRetry(null)}>
          Back to game
        </button>
      </div>
    </div>
  );
}

function CriticalMoments({ a, retry, onRetry, onShow }: { a: GameAnalysis; retry: RetryState | null; onRetry: (m: CriticalMoment) => void; onShow: (ply: number) => void }) {
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  if (!a.critical.length)
    return (
      <section className="card">
        <h2>Critical moments</h2>
        <p>No big swings from your side this game — nothing cost you more than a few percent. Clean play.</p>
      </section>
    );
  return (
    <section className="card">
      <h2>Critical moments</h2>
      <p className="muted small">The biggest swings from your moves. Try to find the better move before revealing it.</p>
      <div className="moments">
        {a.critical.map((m) => {
          const open = revealed.has(m.ply) || (retry?.moment.ply === m.ply && (retry.status === 'revealed' || retry.status === 'correct'));
          return (
            <div key={m.ply} className={`moment tone-${CLASS_INFO[m.cls].tone}`}>
              <div className="moment-head">
                <button className="link" onClick={() => onShow(m.ply)}>
                  Move {Math.floor(m.ply / 2) + 1}
                  {m.ply % 2 === 0 ? '.' : '...'} {m.playedSan}
                </button>
                <span className={`class-chip tone-${CLASS_INFO[m.cls].tone}`}>
                  {CLASS_INFO[m.cls].label} · −{Math.round(m.loss)}%
                </span>
              </div>
              {open ? (
                <p>
                  Better: <strong>{m.bestLine.slice(0, 4).join(' ')}</strong>. {m.why}
                </p>
              ) : (
                <p className="muted small">Your chances went from {Math.round(m.winBefore)}% to {Math.round(m.winAfter)}%.</p>
              )}
              <div className="btn-row">
                <button className="btn small primary" onClick={() => onRetry(m)}>
                  Find the better move
                </button>
                {!open && (
                  <button className="btn small" onClick={() => setRevealed(new Set([...revealed, m.ply]))}>
                    Reveal
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Focus({ a, history, onShow }: { a: GameAnalysis; history: GameAnalysis[]; onShow: (ply: number) => void }) {
  const points = focusPoints(a, history);
  return (
    <section className="card focus-card">
      <h2>Focus for your next game</h2>
      {points.map((p, i) => (
        <div key={i} className={`focus-point ${p.kind}`}>
          <div className="focus-title">{p.title}</div>
          <p className="small">{p.body}</p>
          {p.plies.length > 0 && (
            <div className="small muted">
              In this game:{' '}
              {p.plies.slice(0, 3).map((ply, j) => (
                <span key={ply}>
                  {j > 0 && ', '}
                  <button className="link" onClick={() => onShow(ply)}>
                    move {Math.floor(ply / 2) + 1}
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

function Patterns({ a, onShow }: { a: GameAnalysis; onShow: (ply: number) => void }) {
  const hits = a.patterns.filter((p) => p.color === a.userColor);
  const good = hits.filter((h) => PATTERN_INFO[h.id].positive);
  const bad = hits.filter((h) => !PATTERN_INFO[h.id].positive);
  if (!hits.length) return null;
  return (
    <section className="card">
      <h2>Patterns spotted</h2>
      <ul className="pattern-list">
        {[...bad, ...good].map((h, i) => (
          <li key={i} className={PATTERN_INFO[h.id].positive ? 'pos' : 'neg'}>
            <strong>{PATTERN_INFO[h.id].label}</strong>
            {h.ply >= 0 && (
              <>
                {' '}
                ·{' '}
                <button className="link" onClick={() => onShow(h.ply)}>
                  move {Math.floor(h.ply / 2) + 1}
                </button>
              </>
            )}
            <div className="small">{h.detail}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Phases({ a }: { a: GameAnalysis }) {
  const q = a.quality[a.userColor];
  if (!q) return null;
  const phases = ['opening', 'middlegame', 'endgame'] as const;
  return (
    <section className="card">
      <h2>By phase</h2>
      <div className="tiles">
        {phases.map((p) => {
          const v = q.phaseAccuracy[p];
          return (
            <div key={p} className="tile">
              <div className="muted small">{p[0]!.toUpperCase() + p.slice(1)}</div>
              <div className="tile-num">{v ? `${Math.round(v.acc)}%` : '—'}</div>
              <div className="muted small">{v ? `${v.n} move${v.n === 1 ? '' : 's'}` : 'not reached'}</div>
            </div>
          );
        })}
      </div>
      <p className="muted small">Average move accuracy per phase. Opening = first 10 moves (longer while still in theory, shorter after heavy trades); endgame = six or fewer queens, rooks and minor pieces left.</p>
    </section>
  );
}

function OpeningReport({ a, game, onShow }: { a: GameAnalysis; game: GameRecord; onShow: (ply: number) => void }) {
  const o = a.opening;
  if (!o) return null;
  const me = game.userColor;
  const left = o.leftTheoryPly;
  const leftMove = left !== null ? a.moves[left] : undefined;
  return (
    <section className="card">
      <h2>Opening</h2>
      <p>
        <strong>{o.name}</strong> <span className="muted">({o.eco})</span>
      </p>
      {left === null ? (
        <p>The whole game stayed within known theory as far as the opening database goes.</p>
      ) : leftMove ? (
        <p>
          {o.leftBy === me ? 'You' : 'Your opponent'} left known theory on{' '}
          <button className="link" onClick={() => onShow(left)}>
            move {Math.floor(left / 2) + 1} ({leftMove.san})
          </button>
          .{' '}
          {o.leftBy === me
            ? leftMove.loss < 5
              ? 'A sound, less common choice — leaving theory is never a mistake by itself, and this one kept the balance.'
              : `That move cost about ${Math.round(leftMove.loss)}% winning chances — not because it's unusual, but because of what it does to the position. Better was ${leftMove.bestSan}.`
            : leftMove.loss < 5
              ? 'Their deviation was sound.'
              : `Their deviation was dubious (−${Math.round(leftMove.loss)}%) — a chance for you.`}{' '}
          {o.exitWin !== null && <>Your winning chances at that point: {Math.round(o.exitWin)}%.</>}
        </p>
      ) : null}
    </section>
  );
}

function TimeSection({ a, game, onShow }: { a: GameAnalysis; game: GameRecord; onShow: (ply: number) => void }) {
  const t = a.time;
  const points = useMemo(
    () =>
      a.moves
        .filter((m) => m.color === game.userColor)
        .map((m) => ({ ply: m.ply, san: m.san, seconds: m.timeSpentMs / 1000, clockMs: m.clockAfterMs, error: m.loss >= 10 && CLASS_INFO[m.cls].tone === 'bad' })),
    [a, game.userColor],
  );
  if (game.baseSec === 0) return null;
  if (!t)
    return (
      <section className="card">
        <h2>Time</h2>
        <p className="muted">Too few moves for a time report.</p>
      </section>
    );
  const rate = (b: { moves: number; errors: number }) => (b.moves ? `${Math.round((100 * b.errors) / b.moves)}%` : '—');
  return (
    <section className="card">
      <h2>Time</h2>
      <TimeChart points={points} medianSec={t.medianMs / 1000} onSelect={onShow} />
      <div className="tiles">
        <div className="tile">
          <div className="muted small">Avg per move</div>
          <div className="tile-num">{(t.avgMs / 1000).toFixed(1)}s</div>
        </div>
        <div className="tile">
          <div className="muted small">Clock at endgame</div>
          <div className="tile-num">{t.endgameClockMs != null ? formatClock(t.endgameClockMs) : '—'}</div>
        </div>
        <div className="tile">
          <div className="muted small">Time-trouble moves</div>
          <div className="tile-num">{t.timeTroubleMoves}</div>
        </div>
      </div>
      <p className="small">
        Mistake rate — fast moves: {rate(t.fast)} ({t.fast.moves}), slow moves: {rate(t.slow)} ({t.slow.moves}), low on time: {rate(t.lowTime)} ({t.lowTime.moves}).
      </p>
      {t.notes.length > 0 && (
        <ul>
          {t.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
      {t.longThinks.length > 0 && (
        <p className="small muted">
          Longest thinks:{' '}
          {t.longThinks.map((l, i) => (
            <span key={l.ply}>
              {i > 0 && ', '}
              <button className="link" onClick={() => onShow(l.ply)}>
                {Math.floor(l.ply / 2) + 1}. {l.san}
              </button>{' '}
              ({Math.round(l.spentMs / 1000)}s)
            </span>
          ))}
        </p>
      )}
    </section>
  );
}
