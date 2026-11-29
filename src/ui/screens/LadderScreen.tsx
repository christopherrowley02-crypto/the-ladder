import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { ROSTER, TIERS, botRating, isCalibrated, type BotDef } from '../../bots/roster';
import { personality } from '../../bots/personalities';
import { DEFAULT_PROGRESS, getProgress } from '../../ladder/progress';
import { navigate } from '../router';
import { lichessToChesscom } from '../../profile/conversion';
import { Banners } from '../components/Banners';
import { Portrait } from '../pixel/Portrait';
import { botPortrait, getAvatar } from '../pixel/avatars';
import { PixelScene } from '../pixel/Scene';
import { useSettings } from '../settings';

function greeting(name: string): string {
  const h = new Date().getHours();
  const part = h < 5 ? 'Late-night chess' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  return name && name !== 'You' ? `${part}, ${name} · your rung` : `${part} · your rung`;
}

export function ratingText(b: BotDef, cat: 'bullet' | 'blitz' | 'rapid' = 'blitz'): { main: string; cc: string; measured: boolean } {
  const r = botRating(b, cat);
  if (!r.measured) return { main: `~${b.designRating}`, cc: '', measured: false };
  return { main: String(Math.round(r.rating)), cc: String(Math.round(lichessToChesscom(r.rating, cat).rating / 10) * 10), measured: true };
}

export function LadderScreen() {
  const progress = useLiveQuery(() => getProgress(), []) ?? DEFAULT_PROGRESS;
  const active = useLiveQuery(() => db.matches.where('status').equals('active').toArray(), []) ?? [];
  const current = ROSTER[progress.highestUnlocked]!;
  const tierOf = TIERS.find((t) => t.id === current.tier)!;
  const { settings } = useSettings();

  return (
    <div className="screen narrow">
      <Banners />
      <div className="ladder-hero card">
        {settings.look !== 'classic' && (
          <div className="hero-scene">
            <PixelScene kind={settings.look === 'neon' ? 'city' : 'valley'} you={getAvatar(settings.avatarId).portrait} opponent={botPortrait(current)} />
          </div>
        )}
        <div className="hero-row">
          <Portrait spec={botPortrait(current)} size={64} />
          <div>
        <div className="muted small">{greeting(settings.playerName)}</div>
        <div className="hero-title">
          {progress.highestUnlocked + 1} / {ROSTER.length} · {tierOf.name} tier
        </div>
        <div className="muted">
          Next opponent: <strong>{current.name}</strong> — {personality(current.personality).name.toLowerCase()}
        </div>
          </div>
        </div>
        <div className="btn-row">
          <button className="btn primary" onClick={() => navigate(`/bot/${current.id}`)}>
            {active.some((m) => m.botId === current.id) ? 'Continue match' : 'Challenge'} {current.name}
          </button>
        </div>
        <div className="ladder-progress" aria-label="Ladder progress">
          {ROSTER.map((b, i) => (
            <span key={b.id} className={`lp-seg${progress.cleared.includes(i) ? ' cleared' : ''}${i === progress.highestUnlocked ? ' current' : ''}${b.boss ? ' boss' : ''}`} />
          ))}
        </div>
      </div>
      {!isCalibrated() && (
        <p className="muted small">
          Bot ratings marked ~ are design targets, not yet measured. Run <code>npm run calibrate</code> to measure them.
        </p>
      )}
      {TIERS.map((tier) => {
        const bots = ROSTER.map((b, i) => ({ b, i })).filter((x) => x.b.tier === tier.id);
        const tierLocked = bots[0]!.i > progress.highestUnlocked;
        return (
          <section key={tier.id} className={`tier${tierLocked ? ' locked' : ''}`}>
            <div className="tier-head">
              <h2>{tier.name} tier</h2>
              <span className="muted small">{tier.blurb}</span>
            </div>
            <div className="rungs">
              {bots.map(({ b, i }) => {
                const locked = i > progress.highestUnlocked;
                const cleared = progress.cleared.includes(i);
                const r = ratingText(b);
                const match = active.find((m) => m.botId === b.id);
                return (
                  <button
                    key={b.id}
                    className={`rung${locked ? ' locked' : ''}${cleared ? ' cleared' : ''}${i === progress.highestUnlocked ? ' current' : ''}${b.boss ? ' boss' : ''}`}
                    onClick={() => !locked && navigate(`/bot/${b.id}`)}
                    disabled={locked}
                    aria-label={`${b.name}${locked ? ' (locked)' : ''}`}
                  >
                    <span className="rung-no">{i + 1}</span>
                    <Portrait spec={botPortrait(b)} size={42} />
                    <span className="rung-main">
                      <span className="rung-name">
                        {b.name}
                        {b.boss && <span className="badge boss-badge">Boss</span>}
                      </span>
                      <span className="muted small">{personality(b.personality).name}</span>
                    </span>
                    <span className="rung-rating">
                      <span className={r.measured ? '' : 'unmeasured'}>{r.main}</span>
                      {r.cc && <span className="muted small">≈{r.cc} c.com</span>}
                    </span>
                    <span className="rung-state" aria-hidden>
                      {locked ? '🔒' : cleared ? '✓' : match ? '●' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
