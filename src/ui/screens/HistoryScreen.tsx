import { memo, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { navigate } from '../router';
import { EmptyState } from '../components/EmptyState';
import { userScore, type GameRecord } from '../../game/types';
import type { GameAnalysis } from '../../analysis/analyzeGame';
import { personalityOf } from '../../profile/stats';
import { PATTERN_INFO } from '../../analysis/patterns/info';
import type { PatternId } from '../../analysis/patterns';

export function HistoryScreen({ query }: { query: URLSearchParams }) {
  const games = useLiveQuery(() => db.games.orderBy('createdAt').reverse().toArray(), []);
  const stored = useLiveQuery(() => db.analyses.toArray(), []);
  const [text, setText] = useState('');
  const [result, setResult] = useState<'all' | 'win' | 'draw' | 'loss'>('all');
  const [cat, setCat] = useState(query.get('cat') ?? 'all');
  const [color, setColor] = useState(query.get('color') ?? 'all');
  const style = query.get('style')?.split(',') ?? null;
  const pattern = query.get('pattern') as PatternId | null;
  const opening = query.get('opening');
  const phase = query.get('phase');

  const analyses = useMemo(() => new Map<number, GameAnalysis>((stored ?? []).map((s) => [s.gameId, s.data as GameAnalysis])), [stored]);
  if (!games) return null;
  const filtered = games.filter((g) => {
    const a = g.id !== undefined ? analyses.get(g.id) : undefined;
    const s = userScore(g);
    if (result === 'win' && s !== 1) return false;
    if (result === 'draw' && s !== 0.5) return false;
    if (result === 'loss' && s !== 0) return false;
    if (cat !== 'all' && g.category !== cat) return false;
    if (color !== 'all' && g.userColor !== color) return false;
    if (style && !style.includes(personalityOf(g) ?? '')) return false;
    if (pattern && !a?.patterns.some((p) => p.id === pattern && p.color === g.userColor)) return false;
    if (opening && a?.opening?.family !== opening) return false;
    if (phase && !a?.phases.includes(phase as never)) return false;
    if (text) {
      const opp = g.userColor === 'w' ? g.black.name : g.white.name;
      const hay = `${opp} ${a?.opening?.name ?? ''} ${g.tcId}`.toLowerCase();
      if (!hay.includes(text.toLowerCase())) return false;
    }
    return true;
  });
  const active = [style && `opponent style: ${style.join(', ')}`, pattern && `pattern: ${PATTERN_INFO[pattern]?.label}`, opening && `opening: ${opening}`, phase && `reached the ${phase}`].filter(Boolean);
  return (
    <div className="screen narrow">
      <h1>Games</h1>
      <div className="filters card" hidden={games.length === 0}>
        <input className="search" placeholder="Search opponent or opening" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search games" />
        <div className="filter-row">
          <select className="select" value={result} onChange={(e) => setResult(e.target.value as typeof result)} aria-label="Result">
            <option value="all">All results</option>
            <option value="win">Wins</option>
            <option value="draw">Draws</option>
            <option value="loss">Losses</option>
          </select>
          <select className="select" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Time control">
            <option value="all">All time controls</option>
            <option value="bullet">Bullet</option>
            <option value="blitz">Blitz</option>
            <option value="rapid">Rapid</option>
            <option value="untimed">Untimed</option>
          </select>
          <select className="select" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Colour">
            <option value="all">Both colours</option>
            <option value="w">White</option>
            <option value="b">Black</option>
          </select>
        </div>
        {active.length > 0 && (
          <div className="small">
            Showing games with {active.join(' · ')}.{' '}
            <button className="link" onClick={() => navigate('/history')}>
              Clear
            </button>
          </div>
        )}
      </div>
      {games.length === 0 ? (
        <EmptyState
          title="No games yet"
          actions={
            <button className="btn primary" onClick={() => navigate('/')}>
              Find an opponent
            </button>
          }
        >
          Finished games land here, each one analysed move by move — with your best moments, the turning points and a chance to retry them.
        </EmptyState>
      ) : (
        <p className="muted small">
          {filtered.length} of {games.length} games
        </p>
      )}
      <div className="game-list">
        {filtered.map((g) => (
          <GameRow key={g.id} g={g} a={g.id !== undefined ? analyses.get(g.id) : undefined} />
        ))}
      </div>
    </div>
  );
}

/** One shared formatter: creating one per row is surprisingly slow on phones. */
const dateFormat = new Intl.DateTimeFormat();

export const GameRow = memo(function GameRow({ g, a }: { g: GameRecord; a?: GameAnalysis | undefined }) {
  const s = userScore(g);
  const opp = g.userColor === 'w' ? g.black : g.white;
  const acc = a?.accuracy[g.userColor];
  return (
    <button className="game-row" onClick={() => navigate(`/game/${g.id}`)}>
      <span className={`res-dot ${s === 1 ? 'win' : s === 0 ? 'loss' : 'draw'}`}>{s === 1 ? 'W' : s === 0 ? 'L' : 'D'}</span>
      <span className="game-row-main">
        <span className="game-row-title">
          vs {opp.name}
          {opp.kind === 'bot' && <span className="muted"> ({Math.round(opp.rating)})</span>}
        </span>
        <span className="muted small">
          {dateFormat.format(g.createdAt)} · {g.tcId === 'untimed' ? 'Untimed' : g.tcId} · {g.userColor === 'w' ? 'White' : 'Black'} · {Math.ceil(g.moves.length / 2)} moves
          {a?.opening ? ` · ${a.opening.family}` : ''}
        </span>
      </span>
      <span className="game-row-acc">{acc != null ? `${Math.round(acc)}%` : g.analysisStatus === 'done' ? '' : '…'}</span>
    </button>
  );
});
