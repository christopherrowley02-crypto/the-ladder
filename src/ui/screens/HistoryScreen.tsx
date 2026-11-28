import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { navigate } from '../router';
import { userScore, type GameRecord } from '../../game/types';

export function HistoryScreen() {
  const games = useLiveQuery(() => db.games.orderBy('createdAt').reverse().toArray(), []);
  if (!games) return null;
  return (
    <div className="screen narrow">
      <h1>Games</h1>
      {games.length === 0 && <p className="muted">No games yet.</p>}
      <div className="game-list">
        {games.map((g) => (
          <GameRow key={g.id} g={g} />
        ))}
      </div>
    </div>
  );
}

export function GameRow({ g }: { g: GameRecord }) {
  const s = userScore(g);
  const opp = g.userColor === 'w' ? g.black : g.white;
  return (
    <button className="game-row" onClick={() => navigate(`/game/${g.id}`)}>
      <span className={`res-dot ${s === 1 ? 'win' : s === 0 ? 'loss' : 'draw'}`}>{s === 1 ? 'W' : s === 0 ? 'L' : 'D'}</span>
      <span className="game-row-main">
        <span className="game-row-title">
          vs {opp.name}
          {opp.kind === 'bot' && <span className="muted"> ({Math.round(opp.rating)})</span>}
        </span>
        <span className="muted small">
          {new Date(g.createdAt).toLocaleDateString()} · {g.tcId === 'untimed' ? 'Untimed' : g.tcId} · {g.userColor === 'w' ? 'White' : 'Black'} ·{' '}
          {Math.ceil(g.moves.length / 2)} moves
        </span>
      </span>
    </button>
  );
}
