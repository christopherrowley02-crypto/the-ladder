import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { getSavedGame, clearSavedGame, resignSavedGame, resumeSavedGame } from '../gameFlow';
import { gamesSinceBackup } from '../../db/backup';
import { useActiveSession } from '../activeGame';
import { navigate } from '../router';

/** Unfinished game after a reload, and the backup reminder (PLAN R14). */
export function Banners() {
  const active = useActiveSession();
  const [tick, setTick] = useState(0);
  const saved = useLiveQuery(() => getSavedGame(), [tick, active?.uuid]);
  const since = useLiveQuery(() => gamesSinceBackup(), [tick]);
  const showSaved = saved && (!active || active.uuid !== saved.uuid) && saved.moves.length > 0;
  return (
    <>
      {showSaved && (
        <div className="banner card">
          <div>
            <strong>Unfinished game</strong> vs {saved.opponentName} ({Math.ceil(saved.moves.length / 2)} moves played{saved.options.mode === 'ladder' ? ', ladder match' : ''}).
          </div>
          <div className="btn-row">
            <button
              className="btn small primary"
              onClick={() => {
                resumeSavedGame(saved);
                navigate('/play');
              }}
            >
              Resume
            </button>
            <button
              className="btn small"
              onClick={() => {
                if (saved.options.mode === 'ladder') resignSavedGame(saved);
                else void clearSavedGame();
                setTick((t) => t + 1);
              }}
            >
              {saved.options.mode === 'ladder' ? 'Resign it' : 'Discard'}
            </button>
          </div>
        </div>
      )}
      {since !== undefined && since >= 10 && (
        <div className="banner card">
          You've played {since} games since your last backup. Browsers can clear site data —{' '}
          <button className="link" onClick={() => navigate('/settings')}>
            export a backup
          </button>
          .
        </div>
      )}
    </>
  );
}
