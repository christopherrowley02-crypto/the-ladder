import { memo, useEffect, useState } from 'react';
import { formatClock } from '../../game/clock';
import type { Color } from '../../game/clock';
import type { GameSession } from '../../game/GameSession';
import { Portrait } from '../pixel/Portrait';
import type { PortraitSpec } from '../pixel/art';

export interface PlayerBarProps {
  name: string;
  subtitle?: string;
  /** Whose clock to show (omit for untimed games). */
  clock?: { session: GameSession; color: Color };
  active: boolean;
  thinking?: boolean;
  material?: string;
  portrait?: PortraitSpec;
  ring?: string;
}

const LOW_MS = 20_000;

/** The ticking clock. It subscribes to the session itself, so a tick re-renders only this. */
const LiveClock = memo(function LiveClock({ session, color, active, name }: { session: GameSession; color: Color; active: boolean; name: string }) {
  const read = () => {
    const ms = session.remaining(color);
    return `${formatClock(ms)}${ms < LOW_MS ? '!' : ''}`;
  };
  const [shown, setShown] = useState(read);
  useEffect(() => {
    const update = () => setShown(read()); // same text → React skips the render
    update();
    const offTick = session.subscribeTick(update);
    const offMove = session.subscribe(update);
    return () => {
      offTick();
      offMove();
    };
  }, [session, color]); // eslint-disable-line react-hooks/exhaustive-deps
  const low = shown.endsWith('!');
  return (
    <div className={`clock${active ? ' running' : ''}${low ? ' low' : ''}`} aria-label={`${name} clock`}>
      {low ? shown.slice(0, -1) : shown}
    </div>
  );
});

export function PlayerBar({ name, subtitle, clock, active, thinking, material, portrait, ring }: PlayerBarProps) {
  return (
    <div className={`player-bar${active ? ' active' : ''}`}>
      {portrait && <Portrait spec={portrait} size={40} {...(ring ? { ring } : {})} />}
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
      {clock && <LiveClock session={clock.session} color={clock.color} active={active} name={name} />}
    </div>
  );
}
