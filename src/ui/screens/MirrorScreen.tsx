import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { GameAnalysis } from '../../analysis/analyzeGame';
import { buildMirrorProfile, mirrorSummary, MIRROR_MIN_GAMES } from '../../bots/mirror';
import { computeRatings } from '../../profile/ratings';
import { lichessToChesscom } from '../../profile/conversion';
import { useSettings } from '../settings';
import { setMirror } from '../opponents';
import { startGame } from '../gameFlow';
import { navigate } from '../router';
import { ColorPicker, TimeControlPicker } from './PlayScreen';
import { Portrait } from '../pixel/Portrait';
import { getAvatar, mirrorPortrait } from '../pixel/avatars';
import { getTimeControl } from '../../core/timeControl';

/** "Play vs Yourself": a bot built from your games, at any rating. */
export function MirrorScreen() {
  const { settings, update } = useSettings();
  const games = useLiveQuery(() => db.games.toArray(), []);
  const stored = useLiveQuery(() => db.analyses.toArray(), []);
  const data = useMemo(() => {
    if (!games || !stored) return null;
    const analyses = new Map<number, GameAnalysis>(stored.map((s) => [s.gameId, s.data as GameAnalysis]));
    const profile = buildMirrorProfile(games, analyses);
    const ratings = computeRatings(games, analyses);
    const est = ratings.blitz.current?.mostLikely ?? ratings.rapid.current?.mostLikely ?? ratings.bullet.current?.mostLikely ?? null;
    return { profile, est };
  }, [games, stored]);
  const [rating, setRating] = useState<number | null>(null);
  const [tcId, setTc] = useState(settings.lastTcId);
  const [color, setColor] = useState<'w' | 'b' | 'random'>('random');
  if (!data) return null;
  const { profile, est } = data;
  const r = rating ?? Math.round((est ?? 1400) / 10) * 10;
  const avatar = getAvatar(settings.avatarId);
  const enough = profile.analysed >= MIRROR_MIN_GAMES;
  const name = `${settings.playerName === 'You' ? 'Your' : `${settings.playerName}'s`} mirror`;
  const cc = Math.round(lichessToChesscom(r, getTimeControl(tcId).category === 'untimed' ? 'blitz' : (getTimeControl(tcId).category as 'bullet' | 'blitz' | 'rapid')).rating / 10) * 10;

  const start = () => {
    update({ lastTcId: tcId });
    setMirror(profile, r, name);
    startGame({ opponentId: 'mirror', tcId, color, mode: 'mirror', playerName: settings.playerName, sound: settings.sound, mirrorRating: r });
    navigate('/play');
  };

  return (
    <div className="screen narrow">
      <button className="btn small" onClick={() => navigate('/play')}>
        ← Play
      </button>
      <div className="card mirror-hero">
        <div className="mirror-faces" aria-hidden>
          <Portrait spec={avatar.portrait} size={72} ring={avatar.pieceHue} />
          <span className="vs">vs</span>
          <Portrait spec={mirrorPortrait(avatar)} size={72} ring="#c9d1d9" />
        </div>
        <h1>Play vs Yourself</h1>
        <p>Your mirror plays your openings, shares your habits and slips in the same places you do — at whatever strength you choose.</p>
      </div>

      <section className="card">
        <h2>What your mirror learned</h2>
        {profile.games === 0 ? (
          <p className="muted">Nothing yet — play a few games first. Your mirror learns from every game you finish.</p>
        ) : (
          <>
            {!enough && (
              <p className="warn-text small">
                Still a rough sketch: it learns your style from analysed games and has {profile.analysed} of the {MIRROR_MIN_GAMES} it needs. Your openings are already in.
              </p>
            )}
            <ul className="learned">
              {mirrorSummary(profile).map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
            <p className="muted small">
              Based on {profile.games} game{profile.games === 1 ? '' : 's'} ({profile.analysed} analysed).
            </p>
          </>
        )}
      </section>

      <section className="card">
        <h2>Strength</h2>
        <div className="slider-row">
          <input type="range" min={800} max={2600} step={10} value={r} onChange={(e) => setRating(Number(e.target.value))} aria-label="Mirror rating" />
          <div className="slider-val">
            <strong>{r}</strong>
            <span className="muted small">≈ {cc} Chess.com</span>
          </div>
        </div>
        <div className="chips">
          {est !== null && (
            <button className="chip" onClick={() => setRating(Math.round(est / 10) * 10)}>
              You today (~{Math.round(est)})
            </button>
          )}
          {est !== null && (
            <button className="chip" onClick={() => setRating(Math.round((est + 200) / 10) * 10)}>
              You, +200
            </button>
          )}
          <button className="chip" onClick={() => setRating(2200)}>
            You as a master
          </button>
        </div>
        <p className="muted small">Same habits, different level: the strength is set through the same calibration as the ladder bots. Mirror games count toward your profile but not your rating.</p>
      </section>
      <TimeControlPicker value={tcId} onChange={setTc} categories={['bullet', 'blitz', 'rapid', 'untimed']} />
      <ColorPicker value={color} onChange={setColor} />
      <button className="btn primary block" onClick={start} disabled={profile.games === 0}>
        Play your mirror
      </button>
    </div>
  );
}
