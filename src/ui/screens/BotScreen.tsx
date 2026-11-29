import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { ROSTER, TIERS, botRating, getBot } from '../../bots/roster';
import { personality } from '../../bots/personalities';
import { activeMatch, bestOfFor, DEFAULT_PROGRESS, getProgress, nextColor, startMatch, statusOf } from '../../ladder/progress';
import { useSettings } from '../settings';
import { startGame } from '../gameFlow';
import { navigate } from '../router';
import { ColorPicker, TimeControlPicker } from './PlayScreen';
import { GameRow } from './HistoryScreen';
import { lichessToChesscom } from '../../profile/conversion';
import { userScore } from '../../game/types';
import { getTimeControl } from '../../core/timeControl';
import { QUALITY_MODEL } from '../../profile/qualityModel';
import { Portrait } from '../pixel/Portrait';
import { botPortrait, getAvatar } from '../pixel/avatars';
import { PixelScene } from '../pixel/Scene';

export function BotScreen({ id }: { id: string }) {
  const bot = getBot(id);
  const idx = ROSTER.indexOf(bot);
  const { settings, update } = useSettings();
  const progress = useLiveQuery(() => getProgress(), []) ?? DEFAULT_PROGRESS;
  const match = useLiveQuery(() => activeMatch(idx), [idx]);
  const status = useLiveQuery(async () => (match ? statusOf(match) : null), [match?.id, match?.gameIds.length]);
  const games = useLiveQuery(() => db.games.where('botId').equals(bot.id).reverse().sortBy('createdAt'), [bot.id]) ?? [];
  const [tcId, setTc] = useState(settings.lastTcId);
  const [color, setColor] = useState<'w' | 'b' | 'random'>(settings.lastColor);
  const pers = personality(bot.personality);
  const locked = idx > progress.highestUnlocked;
  const bestOf = bestOfFor(idx, settings);
  const tier = TIERS.find((t) => t.id === bot.tier)!;
  const score = games.reduce((s, g) => s + userScore(g), 0);

  const playMatchGame = async () => {
    update({ lastTcId: tcId });
    const m = match ?? (await startMatch(idx, bestOf, tcId));
    startGame({ opponentId: bot.id, tcId, color: nextColor(m), mode: 'ladder', matchId: m.id, rungIndex: idx, playerName: settings.playerName, sound: settings.sound });
    navigate('/play');
  };
  const playFree = () => {
    update({ lastTcId: tcId, lastColor: color });
    startGame({ opponentId: bot.id, tcId, color, mode: 'free', playerName: settings.playerName, sound: settings.sound });
    navigate('/play');
  };

  return (
    <div className="screen narrow">
      <button className="btn small" onClick={() => navigate('/')}>
        ← Ladder
      </button>
      <div className="card bot-card">
        {settings.look !== 'classic' && (
          <div className="hero-scene">
            <PixelScene kind={settings.look === 'neon' ? 'city' : 'valley'} you={getAvatar(settings.avatarId).portrait} opponent={botPortrait(bot)} duel seed={bot.id} />
          </div>
        )}
        <div className="muted small">
          Rung {idx + 1} · {tier.name} tier{bot.boss ? ' · Boss' : ''}
        </div>
        <div className="hero-row">
          <Portrait spec={botPortrait(bot)} size={84} />
          <h1 className="bot-name">{bot.name}</h1>
        </div>
        <p>{bot.bio}</p>
        <div className="chips">
          <span className="chip static">{pers.name}</span>
        </div>
        <p className="muted small">{pers.blurb}</p>
        <div className="rating-grid">
          {(['bullet', 'blitz', 'rapid'] as const).map((cat) => {
            const r = botRating(bot, cat);
            const range = QUALITY_MODEL.categories[cat]?.range;
            const outside = r.measured && range && (r.rating < range[0] || r.rating > range[1]);
            return (
              <div key={cat} className="rating-cell">
                <div className="muted small">{cat}</div>
                <div className="rating-num" title={outside ? 'Outside the rating range of the human sample for this time control — extrapolated' : undefined}>
                  {r.measured ? Math.round(r.rating) : `~${bot.designRating}`}
                  {outside ? '*' : ''}
                </div>
                <div className="muted small">{r.measured ? `≈ ${Math.round(lichessToChesscom(r.rating, cat).rating / 10) * 10} Chess.com` : 'design target'}</div>
              </div>
            );
          })}
        </div>
        <p className="muted small">
          Lichess-scale estimates from calibration: the human rating whose move quality matches this bot's. Chess.com figures are approximate conversions. * = outside the human sample's
          range, extrapolated.
        </p>
        {games.length > 0 && (
          <p>
            Your record: <strong>{score}</strong> / {games.length} ({games.filter((g) => userScore(g) === 1).length}W {games.filter((g) => userScore(g) === 0.5).length}D{' '}
            {games.filter((g) => userScore(g) === 0).length}L)
          </p>
        )}
      </div>

      {locked ? (
        <div className="card">Locked — win the match on rung {idx} to unlock {bot.name}.</div>
      ) : (
        <>
          <TimeControlPicker value={tcId} onChange={setTc} categories={['bullet', 'blitz', 'rapid', 'untimed']} />
          <section className="card">
            <h2>Ladder match · best of {bestOf}</h2>
            {match && status ? (
              <p>
                Match in progress: <strong>{status.userPoints}</strong>–<strong>{status.botPoints}</strong> after {status.played} game{status.played === 1 ? '' : 's'}.
                {status.tiebreak ? ' Level — sudden-death game next.' : ` You need ${status.toWin} more to win.`} Next game you play{' '}
                {nextColor(match) === 'w' ? 'White' : 'Black'}.
              </p>
            ) : (
              <p className="muted">
                Score more than {bestOf / 2} points to {progress.cleared.includes(idx) ? 'win the match again (you have already cleared this rung)' : 'climb to the next rung'}. Draws count ½. Colours alternate.
                Losing never drops you down the ladder.
              </p>
            )}
            <button className="btn primary block" onClick={() => void playMatchGame()}>
              {match ? `Play game ${(status?.played ?? 0) + 1}` : 'Start match'} · {getTimeControl(tcId).label}
            </button>
          </section>
          <section className="card">
            <h2>Free game</h2>
            <p className="muted small">Doesn't affect ladder progress, but counts toward your profile and rating estimate.</p>
            <ColorPicker value={color} onChange={setColor} bare />
            <button className="btn block" onClick={playFree}>
              Play a free game
            </button>
          </section>
        </>
      )}
      {games.length > 0 && (
        <section>
          <h2>Games vs {bot.name}</h2>
          <div className="game-list">
            {games.slice(0, 10).map((g) => (
              <GameRow key={g.id} g={g} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
