import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BOARD_THEMES, DEFAULT_SETTINGS, LOOKS, useSettings, type Settings } from '../settings';
import { Board, PIECE_SET_NAMES } from '../components/Board';
import { exportAllPgn, exportBackup, gamesSinceBackup, importBackup } from '../../db/backup';
import { downloadText } from '../download';
import { db } from '../../db/db';
import { analysisQueue } from '../../analysis/queue';
import { navigate } from '../router';
import { Portrait } from '../pixel/Portrait';
import { getAvatar } from '../pixel/avatars';
import { resetAll } from '../../db/reset';
import { getActiveSession, setActiveSession } from '../activeGame';

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle-row">
      <span>
        <span className="toggle-label">{label}</span>
        {hint && <span className="muted small"> {hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="setting">
      <div className="toggle-label">{label}</div>
      <div className="chips">
        {options.map(([v, l]) => (
          <button key={String(v)} className={`chip${v === value ? ' selected' : ''}`} onClick={() => onChange(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SettingsScreen() {
  const { settings, update } = useSettings();
  const set = <K extends keyof Settings>(k: K) => (v: Settings[K]) => update({ [k]: v } as Partial<Settings>);
  const since = useLiveQuery(() => gamesSinceBackup(), []);
  const persisted = useLiveQuery(async () => (navigator.storage?.persisted ? navigator.storage.persisted() : false), []);
  const counts = useLiveQuery(async () => ({ games: await db.games.count(), analyses: await db.analyses.count() }), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [msg, setMsg] = useState('');

  const doExport = async () => {
    const b = await exportBackup();
    downloadText(`the-ladder-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(b), 'application/json');
    setMsg(`Exported ${b.games.length} games.`);
  };
  const doImport = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      if (mode === 'replace' && !confirm('Replace ALL data on this device with the backup?')) return;
      const r = await importBackup(data, mode);
      setMsg(mode === 'replace' ? `Restored ${r.added} games.` : `Added ${r.added} games (${r.skipped} already here).`);
      void analysisQueue.resume();
    } catch (e) {
      setMsg(`Import failed: ${(e as Error).message}`);
    }
  };

  return (
    <div className="screen narrow settings">
      <h1>Settings</h1>
      <section className="card">
        <h2>Play</h2>
        <label className="setting">
          <span className="toggle-label">Your name</span>
          <input className="search" value={settings.playerName} onChange={(e) => update({ playerName: e.target.value })} maxLength={30} />
        </label>
        <Choice label="Ladder match length" value={settings.matchBestOf} options={[[1, 'Best of 1'], [3, 'Best of 3'], [5, 'Best of 5'], [7, 'Best of 7']]} onChange={set('matchBestOf')} />
        <Choice label="Boss match length" value={settings.bossBestOf} options={[[3, 'Best of 3'], [5, 'Best of 5'], [7, 'Best of 7']]} onChange={set('bossBestOf')} />
        <Toggle label="Move confirmation" hint="(confirm each move before it's played)" value={settings.moveConfirmation} onChange={set('moveConfirmation')} />
        <Toggle label="Premoves" value={settings.premoves} onChange={set('premoves')} />
        <Toggle label="Show legal moves" value={settings.showLegalMoves} onChange={set('showLegalMoves')} />
        <Toggle label="Always promote to queen" value={settings.autoQueen} onChange={set('autoQueen')} />
        <Toggle label="Eval bar during games" hint="(off by default — it's more instructive to think for yourself)" value={settings.showEvalBarInGame} onChange={set('showEvalBarInGame')} />
        <Toggle label="Sound" value={settings.sound} onChange={set('sound')} />
      </section>

      <section className="card">
        <h2>Look</h2>
        <div className="setting char-row">
          <Portrait spec={getAvatar(settings.avatarId).portrait} size={56} ring={getAvatar(settings.avatarId).pieceHue} />
          <div>
            <div className="toggle-label">{getAvatar(settings.avatarId).name}</div>
            <button className="btn small" onClick={() => navigate('/avatar')}>
              Change character
            </button>
          </div>
        </div>
        <div className="setting">
          <div className="toggle-label">Style</div>
          <div className="look-grid">
            {LOOKS.map((l) => (
              <button key={l.id} className={`look-card${settings.look === l.id ? ' selected' : ''}`} onClick={() => update({ look: l.id })} aria-pressed={settings.look === l.id}>
                <span className={`look-swatch look-${l.id}`} aria-hidden />
                <span className="look-name">{l.name}</span>
                <span className="muted small">{l.blurb}</span>
              </button>
            ))}
          </div>
        </div>
        {settings.look !== 'neon' ? (
          <Choice label="Light or dark" value={settings.theme} options={[['dark', 'Dark'], ['light', 'Light'], ['system', 'System']]} onChange={set('theme')} />
        ) : (
          <p className="muted small">Neon is always dark.</p>
        )}
        <div className="setting">
          <div className="toggle-label">Board</div>
          <div className="chips">
            {BOARD_THEMES.map((t) => (
              <button key={t.id} className={`chip board-chip${t.id === settings.boardTheme ? ' selected' : ''}`} onClick={() => update({ boardTheme: t.id })}>
                <span className="swatch" style={{ background: `linear-gradient(135deg, ${t.light} 50%, ${t.dark} 50%)` }} /> {t.name}
              </button>
            ))}
          </div>
        </div>
        <Choice label="Pieces" value={settings.pieceSet} options={Object.entries(PIECE_SET_NAMES) as Array<[string, string]>} onChange={set('pieceSet')} />
        <div className="board-preview">
          <Board fen="r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3" orientation="white" userColor={null} canMove={false} />
        </div>
      </section>

      <section className="card">
        <h2>Analysis</h2>
        <Choice
          label="Analysis depth"
          value={settings.analysisPreset}
          options={[
            ['fast', 'Fast'],
            ['standard', 'Standard'],
            ['deep', 'Deep'],
          ]}
          onChange={set('analysisPreset')}
        />
        <p className="muted small">
          Every game always gets the same <strong>Standard</strong> analysis (150k nodes per position), so your statistics stay comparable across games. <strong>Fast</strong> shows a quick
          preview first; <strong>Deep</strong> adds a much deeper re-check of the critical moments for better suggestions.
        </p>
      </section>

      <section className="card">
        <h2>Your data</h2>
        <p className="small">
          {counts ? `${counts.games} games, ${counts.analyses} analysed` : ''} — stored only in this browser.{' '}
          {persisted ? 'The browser has agreed to keep it (persistent storage).' : 'The browser may clear it under storage pressure, so keep backups.'}
        </p>
        {since !== undefined && since >= 10 && <p className="warn-text small">You've played {since} games since your last backup.</p>}
        <div className="btn-row">
          <button className="btn primary" onClick={() => void doExport()}>
            Export backup (JSON)
          </button>
          <button className="btn" onClick={() => void exportAllPgn().then((p) => downloadText('the-ladder-games.pgn', p, 'application/x-chess-pgn'))}>
            Export all games (PGN)
          </button>
        </div>
        <div className="setting">
          <div className="toggle-label">Import a backup</div>
          <div className="chips">
            <button className={`chip${mode === 'merge' ? ' selected' : ''}`} onClick={() => setMode('merge')}>
              Merge with this device
            </button>
            <button className={`chip${mode === 'replace' ? ' selected' : ''}`} onClick={() => setMode('replace')}>
              Replace everything
            </button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && void doImport(e.target.files[0])} />
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Choose backup file…
          </button>
        </div>
        {msg && <p className="small">{msg}</p>}
        <div className="btn-row">
          <button
            className="btn small"
            onClick={async () => {
              const all = await db.games.toArray();
              for (const g of all) if (g.id !== undefined) await analysisQueue.enqueue(g.id);
              setMsg(`Re-analysing ${all.length} games in the background.`);
            }}
          >
            Re-analyse all games
          </button>
        </div>
      </section>

      <StartOver onExport={doExport} />

      <section className="card">
        <h2>About</h2>
        <p className="small">
          Engine: Stockfish 19 (lite NNUE, WebAssembly) by the Stockfish developers, via stockfish.js — GPL-3.0; licence text in <code>engine/Copying.txt</code>. Openings: lichess-org/chess-openings
          (CC0). Rating conversion: ChessGoals.com rating comparison. Board: react-chessboard (MIT). Pixel font: Pixelify Sans (SIL OFL 1.1).
        </p>
      </section>
    </div>
  );
}

/** Danger zone: wipe all games and progress (optionally keeping preferences and character). */
function StartOver({ onExport }: { onExport: () => Promise<void> }) {
  const { settings, update } = useSettings();
  const [open, setOpen] = useState(false);
  const [keep, setKeep] = useState(true);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const s = getActiveSession();
    s?.dispose();
    setActiveSession(null);
    analysisQueue.clear();
    await resetAll({ keepSettings: keep });
    if (keep) {
      update({ ...settings });
      navigate('/');
    } else {
      update({ ...DEFAULT_SETTINGS });
      navigate('/avatar');
    }
    setBusy(false);
    setOpen(false);
    setTyped('');
  };
  return (
    <section className="card danger-zone">
      <h2>Start over</h2>
      <p className="small">
        Back to a clean slate: every game, analysis, ladder rung, rating, skill score and placement result is erased from this device. This can't be undone — download a backup first if you might
        want it back.
      </p>
      {!open ? (
        <button className="btn danger" onClick={() => setOpen(true)}>
          Reset everything…
        </button>
      ) : (
        <div className="reset-box">
          <button className="btn" onClick={() => void onExport()}>
            Download a backup first
          </button>
          <label className="toggle-row">
            <span className="toggle-label">Keep my settings and character</span>
            <input type="checkbox" role="switch" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          </label>
          <label className="small confirm-label">
            <span>
              Type <strong>RESET</strong> to confirm
            </span>
            <input className="search" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" aria-label="Type RESET to confirm" />
          </label>
          <div className="btn-row">
            <button className="btn danger" disabled={typed.trim().toUpperCase() !== 'RESET' || busy} onClick={() => void go()}>
              {busy ? 'Erasing…' : 'Erase everything and start over'}
            </button>
            <button
              className="btn"
              onClick={() => {
                setOpen(false);
                setTyped('');
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
