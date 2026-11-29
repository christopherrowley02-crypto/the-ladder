import { useState } from 'react';
import { AVATARS, getAvatar } from '../pixel/avatars';
import { Portrait } from '../pixel/Portrait';
import { PixelSprite } from '../pixel/sprite';
import { PIECE_SPRITES, piecePalette } from '../pixel/art';
import { boardTheme, LOOKS, SettingsContext, useSettings, type SettingsCtx } from '../settings';
import { PixelScene } from '../pixel/Scene';
import { Board } from '../components/Board';
import { navigate } from '../router';

/** Pick your character. Also the first-launch welcome screen. */
export function AvatarScreen({ welcome }: { welcome?: boolean }) {
  const { settings, update } = useSettings();
  const [sel, setSel] = useState(settings.avatarId ?? AVATARS[0]!.id);
  const [name, setName] = useState(settings.playerName === 'You' ? '' : settings.playerName);
  const a = getAvatar(sel);
  const choose = () => {
    update({ avatarId: a.id, boardTheme: a.board, pieceSet: 'pixel', playerName: name.trim() || 'You' });
    navigate(welcome ? '/' : '/settings');
    window.scrollTo(0, 0);
  };
  return (
    <div className="screen narrow avatar-screen">
      {settings.look !== 'classic' && (
        <div className="card scene-card">
          <PixelScene kind={settings.look === 'neon' ? 'city' : 'valley'} you={a.portrait} seed={`welcome-${a.id}`} />
        </div>
      )}
      {welcome ? (
        <div className="welcome">
          <h1>Welcome to The Ladder</h1>
          <p>
            Twenty-six opponents, from first steps to master. Climb at your own pace — every game gets an honest, friendly review, and you'll see how your play grows.
          </p>
          <div className="chips look-chips" role="group" aria-label="Style">
            {LOOKS.map((l) => (
              <button key={l.id} className={`chip${settings.look === l.id ? ' selected' : ''}`} onClick={() => update({ look: l.id })}>
                {l.name}
              </button>
            ))}
          </div>
          <p className="muted">First, who's climbing?</p>
        </div>
      ) : (
        <h1>Your character</h1>
      )}
      <div className="avatar-grid" role="listbox" aria-label="Characters">
        {AVATARS.map((av) => (
          <button key={av.id} role="option" aria-selected={av.id === sel} className={`avatar-card${av.id === sel ? ' selected' : ''}`} onClick={() => setSel(av.id)} style={{ ['--hue' as string]: av.pieceHue }}>
            <Portrait spec={av.portrait} size={64} ring={av.id === sel ? av.pieceHue : undefined} />
            <span className="avatar-name">{av.name}</span>
          </button>
        ))}
      </div>
      <section className="card avatar-preview" style={settings.look === 'cozy' ? undefined : { borderColor: a.pieceHue }}>
        <div className="avatar-preview-head">
          <Portrait spec={a.portrait} size={88} ring={a.pieceHue} />
          <div>
            <div className="hero-title">{a.name}</div>
            <div className="muted">{a.tagline}</div>
            <div className="piece-row" aria-hidden>
              {(['k', 'q', 'r', 'b', 'n', 'p'] as const).map((p) => (
                <span key={p} className="piece-chip">
                  <PixelSprite sprite={PIECE_SPRITES[p]} palette={piecePalette(a.pieceHue, 'light', a.pieceAccent)} size={30} />
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="avatar-board">
          <AvatarBoardPreview avatarId={a.id} board={a.board} />
          <div className="muted small">Comes with the {boardTheme(a.board).name} board — change boards and pieces any time in Settings.</div>
        </div>
        <label className="setting">
          <span className="toggle-label">What should we call you?</span>
          <input className="search" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={24} />
        </label>
        <button className="btn primary block" onClick={choose} style={settings.look === 'cozy' ? undefined : { background: a.pieceHue, borderColor: a.pieceHue }}>
          {welcome ? `Start climbing as ${a.name}` : `Play as ${a.name}`}
        </button>
      </section>
    </div>
  );
}

/** Board preview rendered with the candidate avatar's pieces and board (without saving). */
function AvatarBoardPreview({ avatarId, board }: { avatarId: string; board: string }) {
  const ctx = useSettings();
  return (
    <div className="board-preview">
      <SettingsOverride avatarId={avatarId} board={board} ctx={ctx}>
        <Board fen="r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5" orientation="white" userColor={null} ownColor="w" canMove={false} />
      </SettingsOverride>
    </div>
  );
}

function SettingsOverride({ avatarId, board, ctx, children }: { avatarId: string; board: string; ctx: SettingsCtx; children: React.ReactNode }) {
  return <SettingsContext.Provider value={{ ...ctx, settings: { ...ctx.settings, avatarId, boardTheme: board, pieceSet: 'pixel' } }}>{children}</SettingsContext.Provider>;
}
