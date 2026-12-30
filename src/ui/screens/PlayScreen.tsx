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
import { useLiveQuery } from 'dexie-react-hooks';
import { DEFAULT_PROGRESS, getProgress, nextColor, statusOf } from '../../ladder/progress';
import { ROSTER } from '../../bots/roster';
import { db } from '../../db/db';
import type { MatchStatus } from '../../ladder/match';
import { EvalBar } from '../components/EvalBar';
import { Banners } from '../components/Banners';
import { opponentPortrait } from '../pixel/opponentPortrait';
import { getAvatar, mirrorPortrait } from '../pixel/avatars';
import { PixelSprite } from '../pixel/sprite';
import { MEDAL, MEDAL_PALETTE } from '../pixel/art';
import { getPlacement, nextGame, PLACEMENT_GAMES } from '../../placement/placement';
import { banter } from '../../bots/banter';
import { Portrait } from '../pixel/Portrait';
import { Confetti } from '../components/Confetti';

export function PlayScreen({ query }: { query: URLSearchParams }) {
  const session = useActiveSession();
  if (session) return <GameView key={session.uuid} session={session} />;
  return <Setup query={query} />;
}

function Setup({ query }: { query: URLSearchParams }) {
  const { settings, update } = useSettings();
  const progress = useLiveQuery(() => getProgress(), []) ?? DEFAULT_PROGRESS;
  const choices = opponentChoices().filter((c) => {
    const i = ROSTER.findIndex((b) => b.id === c.id);
    return i < 0 || i <= progress.highestUnlocked;
  });
  const [opp, setOpp] = useState(query.get('opp') ?? choices[0]?.id ?? 'pip');
  const [tcId, setTc] = useState(settings.lastTcId);
  const [color, setColor] = useState<'w' | 'b' | 'random'>(settings.lastColor);
  const categories = ['bullet', 'blitz', 'rapid', 'untimed'] as const;
  const placement = useLiveQuery(() => getPlacement(), []);
  const avatar = getAvatar(settings.avatarId);

  const start = () => {
    update({ lastTcId: tcId, lastColor: color });
    startGame({ opponentId: opp, tcId, color, mode: opp === 'stockfish' ? 'engine' : 'free', playerName: settings.playerName, sound: settings.sound });
  };

  return (
    <div className="screen narrow">
      <Banners />
      <div className="mode-cards">
        <button className="mode-card" onClick={() => navigate('/mirror')}>
          <span className="mode-icon mirror-icon" aria-hidden>
            <Portrait spec={avatar.portrait} size={34} />
            <Portrait spec={mirrorPortrait(avatar)} size={34} />
          </span>
          <span className="mode-text">
            <span className="mode-title">Play vs Yourself</span>
            <span className="muted small">A bot built from your own games, at any rating.</span>
          </span>
        </button>
        <button className="mode-card" onClick={() => navigate('/placement')}>
          <span className="mode-icon" aria-hidden>
            <PixelSprite sprite={MEDAL} palette={MEDAL_PALETTE} size={40} />
          </span>
          <span className="mode-text">
            <span className="mode-title">Placement test</span>
            {placement?.finishedAt ? (
              <span className="mode-status">Done · see your results</span>
            ) : placement ? (
              <span className="mode-status">
                {placement.games.length} of {PLACEMENT_GAMES} played · continue
              </span>
            ) : (
              <span className="muted small">20 games that measure each of your skills.</span>
            )}
          </span>
        </button>
      </div>
      <h1>Free game</h1>
      <p className="muted small">Free games never change your ladder position but do count toward your profile and rating estimate. Bots unlock as you climb.</p>
      <section className="card">
        <h2>Opponent</h2>
        <select className="select" value={opp} onChange={(e) => setOpp(e.target.value)} aria-label="Opponent">
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <p className="muted small">{choices.find((c) => c.id === opp)?.description}</p>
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

export function ColorPicker({ value, onChange, bare }: { value: 'w' | 'b' | 'random'; onChange: (c: 'w' | 'b' | 'random') => void; bare?: boolean }) {
  const chips = (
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
  );
  if (bare) return <div className="color-row">{chips}</div>;
  return (
    <section className="card">
      <h2>Your colour</h2>
      {chips}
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
  const [matchInfo, setMatchInfo] = useState<{ status: MatchStatus; next: 'w' | 'b'; unlockedName?: string } | null>(null);
  const isPlacement = session.opts.mode === 'placement';
  const placement = useLiveQuery(() => (isPlacement ? getPlacement() : Promise.resolve(null)), [isPlacement]);
  const placementDone = !!placement && savedId !== null && savedId > 0 && placement.games.some((g) => g.gameId === savedId);
  const placementNext = placementDone && placement ? nextGame(placement) : null;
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
    void savedIdOf(session)?.then(async (id) => {
      setSavedId(id);
      const matchId = session.opts.matchId;
      if (!matchId) return;
      const m = await db.matches.get(matchId);
      if (!m) return;
      const st = await statusOf(m);
      const progress = await getProgress();
      const unlocked = st.outcome === 'won' && progress.highestUnlocked > m.rungIndex ? ROSTER[m.rungIndex + 1]?.name : undefined;
      setMatchInfo(unlocked ? { status: st, next: nextColor(m), unlockedName: unlocked } : { status: st, next: nextColor(m) });
    });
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
          portrait={opponentPortrait(opp.kind === 'bot' ? opp.botId : '', settings.avatarId)}
          subtitle={oppSub}
          {...(timed ? { clock: { session, color: oppColor } } : {})}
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
        <EvalBar startFen={session.startFen} moves={session.moves.map((m) => m.uci)} userColor={userColor} enabled={settings.showEvalBarInGame && !pending} />
        <PlayerBar
          name={session.opts.user.name}
          portrait={getAvatar(settings.avatarId).portrait}
          ring={getAvatar(settings.avatarId).pieceHue}
          {...(timed ? { clock: { session, color: userColor } } : {})}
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
            {score === 1 && <Confetti />}
            <div className="result-title">{score === 1 ? 'You won!' : score === 0 ? 'Good fight' : 'Draw'}</div>
            <div className="muted">
              {score === 0 ? 'You lost · ' : ''}
              {result.result} · {terminationText(result.termination)}
            </div>
            {opp.kind === 'bot' && (
              <div className="banter">
                <Portrait spec={opponentPortrait(opp.botId, settings.avatarId)} size={40} />
                <div className="bubble">
                  <span className="bubble-name">{opp.name}</span>
                  {banter(opp.botId === 'mirror' ? 'mirror' : opp.botId === 'stockfish' ? 'engine' : (ROSTER.find((b) => b.id === opp.botId)?.personality ?? 'balanced'), score ?? 0.5, session.uuid)}
                </div>
              </div>
            )}
            {matchInfo && (
              <div className="match-line">
                Match: <strong>{matchInfo.status.userPoints}</strong>–<strong>{matchInfo.status.botPoints}</strong>
                {matchInfo.status.outcome === 'won' && ' — match won!'}
                {matchInfo.status.outcome === 'lost' && ' — match lost. Your rung is safe; try again any time.'}
                {matchInfo.status.outcome === 'drawn' && ' — drawn match. Try again!'}
                {!matchInfo.status.outcome && (matchInfo.status.tiebreak ? ' — level: sudden death next.' : ` — next game as ${matchInfo.next === 'w' ? 'White' : 'Black'}.`)}
                {matchInfo.unlockedName && <div className="unlock">New rung unlocked: {matchInfo.unlockedName}</div>}
              </div>
            )}
            {isPlacement && placementDone && placement && (
              <div className="match-line">
                Placement: <strong>{placement.games.length}</strong> of {PLACEMENT_GAMES} done{placement.finishedAt ? ' — test complete! Your results are ready.' : '.'}
              </div>
            )}
            <div className="btn-row">
              {isPlacement && placementNext && (
                <button
                  className="btn primary"
                  onClick={() =>
                    startGame({ opponentId: placementNext.bot.id, tcId: placementNext.tcId, color: placementNext.color, mode: 'placement', playerName: settings.playerName, sound: settings.sound })
                  }
                >
                  Next placement game
                </button>
              )}
              {isPlacement && placement?.finishedAt && placementDone && (
                <button
                  className="btn primary"
                  onClick={() => {
                    setActiveSession(null);
                    navigate('/placement');
                  }}
                >
                  See your results
                </button>
              )}
              {matchInfo && !matchInfo.status.outcome && (
                <button
                  className="btn primary"
                  onClick={() => {
                    const o = session.opts;
                    startGame({
                      opponentId: (o.opponent.info as { botId: string }).botId,
                      tcId: o.tc.id,
                      color: matchInfo.next,
                      mode: 'ladder',
                      matchId: o.matchId!,
                      rungIndex: o.rungIndex!,
                      playerName: settings.playerName,
                      sound: settings.sound,
                    });
                  }}
                >
                  Next game
                </button>
              )}
              {savedId !== null && savedId > 0 && (
                <button
                  className={`btn${(matchInfo && !matchInfo.status.outcome) || isPlacement ? '' : ' primary'}`}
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
                  navigate(session.opts.mode === 'ladder' ? '/' : isPlacement ? '/placement' : '/play');
                }}
              >
                {session.opts.mode === 'ladder' ? 'Back to ladder' : isPlacement ? 'Placement overview' : 'Done'}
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
