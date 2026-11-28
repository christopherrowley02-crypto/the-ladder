import { useEffect, useState } from 'react';
import { getAnalysisEngine } from '../../engine/browserTransport';
import { scoreToCp } from '../../engine/uci';
import { winPercent } from '../../core/winprob';

/** Optional in-game evaluation bar (user's POV). Off by default (spec §5). */
export function EvalBar({ startFen, moves, userColor, enabled }: { startFen: string; moves: string[]; userColor: 'w' | 'b'; enabled: boolean }) {
  const [state, setState] = useState<{ win: number; text: string } | null>(null);
  const key = moves.join(' ');
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void getAnalysisEngine()
      .search({ fen: startFen, moves, nodes: 60_000 })
      .then((r) => {
        const top = r.lines[0];
        if (cancelled || !top) return;
        const stmWhite = (moves.length % 2 === 0) === (startFen.split(' ')[1] !== 'b');
        const cpStm = scoreToCp(top.score);
        const cpUser = (stmWhite ? 1 : -1) * (userColor === 'w' ? 1 : -1) * cpStm;
        const mate = top.score.type === 'mate' ? top.score.value * (stmWhite === (userColor === 'w') ? 1 : -1) : null;
        setState({ win: winPercent(cpUser), text: mate !== null ? `M${Math.abs(mate)}${mate < 0 ? ' against you' : ''}` : `${cpUser >= 0 ? '+' : ''}${(cpUser / 100).toFixed(1)}` });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!enabled) return null;
  return (
    <div className="eval-bar" aria-label={`Evaluation ${state?.text ?? 'pending'}`}>
      <div className="eval-fill" style={{ width: `${state?.win ?? 50}%` }} />
      <span className="eval-text">{state?.text ?? '…'}</span>
    </div>
  );
}
