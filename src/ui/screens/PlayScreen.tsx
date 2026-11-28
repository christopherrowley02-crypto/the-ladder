import { useEffect, useState } from 'react';
import { TIME_CONTROLS } from '../../core/timeControl';
import { useActiveSession, useSessionVersion, setActiveSession } from '../activeGame';
import { Board } from '../components/Board';
import { PlayerBar } from '../components/PlayerBar';
import { MoveList } from '../components/MoveList';
import { useSettings } from '../settings';
import { opponentChoices } from '../opponents';
import { savedIdOf, startGame } from '../gameFlow';
import { navigate } from '../router';
import type { GameSession } from '../../game/GameSession';
import { userScore } from '../../game/types';
import { materialDiff } from '../../core/material';
import { playEndSound } from '../sound';

export function PlayScreen({ query }: { query: URLSearchParams }) {
  const session = useActiveSession();
  if (session) return <GameView session={session} />;
  return <Setup query={query} />;
}

function Setup({ query }: { query: URLSearchParams }) {
  const { settings, update } = useSettings();
  const choices = opponentChoices();
  const [opp, setOpp] = useState(query.get('opp') ?? choices[0]?.id ?? 'stockfish');
  const [tcId, setTc] = useState(settings.lastTcId);
  const [color, setColor] = useState<'w' | 'b' | 'random'>(settings.lastColor);
  const categories = ['bullet', 'blitz', 'rapid', 'untimed'] as const;

  const start = () => {
    update({ lastTcId: tcId, lastColor: color });
    startGame({ opponentId: opp, tcId, color, mode: 'engine', playerName: settings.playerName, sound: settings.sound });
  };

  return (
    <div className="screen narrow">
      <h1>New game</h1>
      <section className="card">
        <h2>Opponent</h2>
        <div className="choice-list">
          {choices.map((c) => (
            <label key={c.id} className={`choice${opp === c.id ? ' selected' : ''}`}>
              <input type="radio" name="opp" checked={opp === c.id} onChange={() => setOpp(c.id)} />
              <div>
                <div className="choice-title">{c.name}</div>
                <div className="muted small">{c.description}</div>
              </div>
            </label>
          ))}
        </div>
      </section>
      <TimeControlPicker value={tcId} onChange={setTc} categories={categories} />
      <ColorPicker value={color} onChange={setColor} />
      <button className="btn primary block" onClick={start}>
        Start game
      </button>
    </div>
  );
}

export function TimeControlPicker({
  value,
  onChange,
  categories,
}: {
  value: string;
  onChange: (id: string) => void;
  categories: readonly ('bullet' | 'blitz' | 'rapid' | 'untimed')[];
}) {
  return (
    <section className="card">
      <h2>Time control</h2>
      {categories.map((cat) => (
        <div key={cat} className="tc-row">
          <div className="tc-cat">{cat[0]!.toUpperCase() + cat.slice(1)}</div>
          <div className="chips">
            {TIME_CONTROLS.filter((t) => t.category === cat).map((t) => (
              <button key={t.id} className={`chip${value === t.id ? ' selected' : ''}`} onClick={() => onChange(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      {value === 'untimed' && <p className="muted small">Untimed games are analysed but don't count toward your rating or time stats.</p>}
    </section>
  );
}

export function ColorPicker({ value, onChange }: { value: 'w' | 'b' | 'random'; onChange: (c: 'w' | 'b' | 'random') => void }) {
  return (
    <section className="card">
      <h2>Your colour</h2>
      <div className="chips">
        {(
          [
            ['w', 'White'],
            ['random', 'Random'],
            ['b', 'Black'],
          ] as const
        ).map(([v, l]) => (
          <button key={v} className={`chip${value === v ? ' selected' : ''}`} onClick={() => onChange(v)}>
            {l}
          </button>
        ))}
      </div>
    </section>
  );
}

function GameView({ session }: { session: GameSession }) {
  useSessionVersion(session);
  const { settings } = useSettings();
  const [flipped, setFlipped] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [pending, setPending] = useState<{ from: string; to: string; promotion?: string } | null>(null);
  const userColor = session.opts.userColor;
  const oppColor = userColor === 'w' ? 'b' : 'w';
  const orientation = (userColor === 'w') !== flipped ? 'white' : 'black';
  const last = session.moves[session.moves.length - 1];
  const opp = session.opts.opponent.info;
  const timed = !session.clock.untimedGame;
  const fen = session.chess.fen();
  const mat = materialDiff(fen);

  useEffect(() => {
    if (!session.over) return;
    void savedIdOf(session)?.then((id) => setSavedId(id));
    if (settings.sound) {
      const s = userScore({ result: session.over.result, userColor });
      playEndSound(s === 0.5 ? null : s === 1);
    }
  }, [session.over, session, settings.sound, userColor]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!session.over && session.moves.length > 0) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [session]);

  const onMove = (from: string, to: string, promotion?: string) => {
    if (settings.moveConfirmation) {
      setPending(promotion ? { from, to, promotion } : { from, to });
      return true;
    }
    return session.userMove(from, to, promotion);
  };

  const oppSub = opp.kind === 'bot' ? `${Math.round(opp.rating)}` : '';
  const result = session.over;
  const score = result ? userScore({ result: result.result, userColor }) : null;

  return (
    <div className="game-layout">
      <div className="board-col">
        <PlayerBar
          name={opp.name}
          subtitle={oppSub}
          clockMs={timed ? session.remaining(oppColor) : null}
          active={!result && session.turn === oppColor}
          thinking={session.opponentThinking && !result}
          material={mat[oppColor] > 0 ? `+${mat[oppColor]}` : ''}
        />
        <Board
          fen={pending ? previewFen(session, pending) : fen}
          orientation={orientation}
          userColor={userColor}
          canMove={session.isUserTurn && !pending}
          onMove={onMove}
          premove={session.premove}
          onPremove={(p) => session.setPremove(p)}
          lastMove={pending ? pending : last ? { from: last.uci.slice(0, 2), to: last.uci.slice(2, 4) } : null}
        />
        <PlayerBar
          name={session.opts.user.name}
          clockMs={timed ? session.remaining(userColor) : null}
          active={!result && session.turn === userColor}
          material={mat[userColor] > 0 ? `+${mat[userColor]}` : ''}
        />
        {pending && (
          <div className="confirm-row">
            <button
              className="btn primary"
              onClick={() => {
                session.userMove(pending.from, pending.to, pending.promotion);
                setPending(null);
              }}
            >
              Confirm move
            </button>
            <button className="btn" onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        )}
      </div>
      <div className="side-col">
        {result && (
          <div className={`card result-card ${score === 1 ? 'win' : score === 0 ? 'loss' : 'draw'}`}>
            <div className="result-title">{score === 1 ? 'You won' : score === 0 ? 'You lost' : 'Draw'}</div>
            <div className="muted">
              {result.result} · {terminationText(result.termination)}
            </div>
            <div className="btn-row">
              {savedId !== null && savedId > 0 && (
                <button
                  className="btn primary"
                  onClick={() => {
                    setActiveSession(null);
                    navigate(`/game/${savedId}`);
                  }}
                >
                  View analysis
                </button>
              )}
              <button
                className="btn"
                onClick={() => {
                  setActiveSession(null);
                  navigate(session.opts.mode === 'ladder' ? '/' : '/play');
                }}
              >
                {session.opts.mode === 'ladder' ? 'Back to ladder' : 'New game'}
              </button>
            </div>
            {savedId === -1 && <p className="muted small">Game aborted before your first move — not recorded.</p>}
          </div>
        )}
        <div className="card move-card">
          <MoveList sans={session.moves.map((m) => m.san)} current={session.moves.length - 1} />
        </div>
        {!result && (
          <div className="btn-row">
            <button className="btn" onClick={() => setFlipped((f) => !f)} aria-label="Flip board">
              Flip
            </button>
            {confirmResign ? (
              <>
                <button className="btn danger" onClick={() => session.resign()}>
                  Confirm resign
                </button>
                <button className="btn" onClick={() => setConfirmResign(false)}>
                  Keep playing
                </button>
              </>
            ) : (
              <button className="btn" onClick={() => setConfirmResign(true)}>
                Resign
              </button>
            )}
          </div>
        )}
        {session.lastReason && import.meta.env.DEV && <div className="muted small">bot: {session.lastReason}</div>}
      </div>
    </div>
  );
}

function previewFen(session: GameSession, m: { from: string; to: string; promotion?: string }): string {
  try {
    const c = new (session.chess.constructor as typeof import('chess.js').Chess)(session.chess.fen());
    c.move(m);
    return c.fen();
  } catch {
    return session.chess.fen();
  }
}

export function terminationText(t: string): string {
  return (
    {
      checkmate: 'checkmate',
      resignation: 'resignation',
      timeout: 'time out',
      'timeout-vs-insufficient': 'time out vs insufficient material',
      stalemate: 'stalemate',
      repetition: 'threefold repetition',
      'fifty-move': '50-move rule',
      insufficient: 'insufficient material',
      agreement: 'agreement',
      abandoned: 'abandoned',
    } as Record<string, string>
  )[t] ?? t;
}
