import { ROSTER } from '../../bots/roster';
import { botPortrait, getAvatar, mirrorPortrait } from './avatars';
import type { PortraitSpec } from './art';

const ROBOT: PortraitSpec = { hair: 'none', accessory: 'helmet', skin: '#b8c4d0', hairColor: '#555', outfit: '#3a4250', accent: '#7a8596' };

/** Portrait for whoever you're playing: a ladder bot, your mirror, or Stockfish. */
export function opponentPortrait(botId: string, avatarId: string | null): PortraitSpec {
  if (botId.startsWith('mirror')) return mirrorPortrait(getAvatar(avatarId));
  const b = ROSTER.find((x) => x.id === botId);
  return b ? botPortrait(b) : ROBOT;
}
