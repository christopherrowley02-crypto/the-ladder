import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { Board } from '../components/Board';
import { MoveList } from '../components/MoveList';
import { downloadText } from '../download';
import { userScore } from '../../game/types';
import { terminationText } from './PlayScreen';

export function GameReviewScreen({ id }: { id: number }) {
  const game = useLiveQuery(() => db.games.get(id), [id]);
  const [ply, setPly] = useState(-1);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (game) setPly(game.moves.length - 1);
  }, [game?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!game) return;
      if (e.key === 'ArrowLeft') setPly((p) => Math.max(-1, p - 1));
      if (e.key === 'ArrowRight') setPly((p) => Math.min(game.moves.length - 1, p + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game]);

  if (game === undefined) return null;
  if (!game) return <div className="screen narrow">Game not found.</div>;

  const fen = ply < 0 ? game.startFen : game.moves[ply]!.fen;
  const mv = ply >= 0 ? game.moves[ply] : undefined;
  const s = userScore(game);
  const orientation = (game.userColor === 'w') !== flipped ? 'white' : 'black';

  return (
    <div className="game-layout">
      <div className="board-col">
        <Board fen={fen} orientation={orientation} userColor={null} canMove={false} lastMove={mv ? { from: mv.uci.slice(0, 2), to: mv.uci.slice(2, 4) } : null} />
        <div className="nav-row">
          <button className="btn" onClick={() => setPly(-1)} aria-label="First move">⏮</button>
          <button className="btn" onClick={() => setPly((p) => Math.max(-1, p - 1))} aria-label="Previous move">◀</button>
          <button className="btn" onClick={() => setPly((p) => Math.min(game.moves.length - 1, p + 1))} aria-label="Next move">▶</button>
          <button className="btn" onClick={() => setPly(game.moves.length - 1)} aria-label="Last move">⏭</button>
          <button className="btn" onClick={() => setFlipped((f) => !f)} aria-label="Flip board">⇅</button>
        </div>
      </div>
      <div className="side-col">
        <div className={`card result-card ${s === 1 ? 'win' : s === 0 ? 'loss' : 'draw'}`}>
          <div className="result-title">
            {game.white.name} vs {game.black.name}
          </div>
          <div className="muted">
            {game.result} · {terminationText(game.termination)} · {game.tcId === 'untimed' ? 'Untimed' : game.tcId}
          </div>
          <div className="btn-row">
            <button className="btn" onClick={() => downloadText(`ladder-game-${game.id}.pgn`, game.pgn, 'application/x-chess-pgn')}>
              Download PGN
            </button>
          </div>
        </div>
        <div className="card move-card">
          <MoveList sans={game.moves.map((m) => m.san)} current={ply} onSelect={setPly} />
        </div>
      </div>
    </div>
  );
}
