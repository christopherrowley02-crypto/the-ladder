import { formatClock } from '../../game/clock';

export interface PlayerBarProps {
  name: string;
  subtitle?: string;
  clockMs: number | null;
  active: boolean;
  thinking?: boolean;
  material?: string;
}

export function PlayerBar({ name, subtitle, clockMs, active, thinking, material }: PlayerBarProps) {
  const low = clockMs !== null && clockMs < 20_000;
  return (
    <div className={`player-bar${active ? ' active' : ''}`}>
      <div className="player-meta">
        <div className="player-name">
          {name}
          {thinking && <span className="thinking-dots" aria-label="thinking" />}
        </div>
        {(subtitle || material) && (
          <div className="player-sub">
            {subtitle}
            {material && <span className="material"> {material}</span>}
          </div>
        )}
      </div>
      {clockMs !== null && (
        <div className={`clock${active ? ' running' : ''}${low ? ' low' : ''}`} aria-label={`${name} clock`}>
          {formatClock(clockMs)}
        </div>
      )}
    </div>
  );
}
