import type { ReactNode } from 'react';
import { useSettings } from '../settings';
import { getAvatar } from '../pixel/avatars';
import { Portrait } from '../pixel/Portrait';

/** Friendly empty state: your character, a line of copy and a next step. */
export function EmptyState({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  const { settings } = useSettings();
  const a = getAvatar(settings.avatarId);
  return (
    <div className="card empty-state">
      <Portrait spec={a.portrait} size={72} ring={a.pieceHue} />
      <h2>{title}</h2>
      <p className="muted">{children}</p>
      {actions && <div className="btn-row">{actions}</div>}
    </div>
  );
}
