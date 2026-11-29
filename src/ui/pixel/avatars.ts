import { SKINS, type PortraitSpec } from './art';
import { seeded } from './sprite';
import type { BotDef, TierId } from '../../bots/roster';
import type { PersonalityId } from '../../bots/personalities';

export interface Avatar {
  id: string;
  name: string;
  tagline: string;
  portrait: PortraitSpec;
  /** Hue your pieces are painted in. */
  pieceHue: string;
  pieceAccent: string;
  /** Board that suits the character (applied when you pick it). */
  board: string;
}

const A = (id: string, name: string, tagline: string, portrait: PortraitSpec, pieceHue: string, pieceAccent: string, board: string): Avatar => ({ id, name, tagline, portrait, pieceHue, pieceAccent, board });

/** Playable characters. Each comes with its own piece colours and a matching board. */
export const AVATARS: Avatar[] = [
  A('ember', 'Ember', 'All gas, no brakes.', { hair: 'spiky', accessory: 'none', skin: SKINS[1]!, hairColor: '#e0552d', outfit: '#b8342a', accent: '#ffb347' }, '#c0392b', '#ffb347', 'sand'),
  A('tide', 'Tide', 'Calm on the surface.', { hair: 'long', accessory: 'none', skin: SKINS[0]!, hairColor: '#1d5f66', outfit: '#138a88', accent: '#7fe0d6' }, '#138a88', '#7fe0d6', 'ocean'),
  A('moss', 'Moss', 'Slow, steady, patient.', { hair: 'short', accessory: 'glasses', skin: SKINS[2]!, hairColor: '#5a3a22', outfit: '#3d8b3d', accent: '#1f1f26' }, '#3d8b3d', '#c8e66b', 'farm'),
  A('plum', 'Plum', 'Thinks three moves ahead.', { hair: 'bun', accessory: 'none', skin: SKINS[3]!, hairColor: '#2a1d24', outfit: '#7a3fa0', accent: '#e0b3ff' }, '#7a3fa0', '#e0b3ff', 'twilight'),
  A('sunny', 'Sunny', 'Always looking for the bright side.', { hair: 'fringe', accessory: 'none', skin: SKINS[0]!, hairColor: '#f2c84b', outfit: '#e09a1e', accent: '#fff3b0' }, '#e6a91e', '#fff3b0', 'sand'),
  A('frost', 'Frost', 'Cool under pressure.', { hair: 'short', accessory: 'headband', skin: SKINS[1]!, hairColor: '#dfe9f3', outfit: '#4f8fd6', accent: '#9fd3ff' }, '#4f8fd6', '#d6efff', 'ice'),
  A('coal', 'Coal', 'Quiet, dark horse.', { hair: 'short', accessory: 'hood', skin: SKINS[4]!, hairColor: '#1b1b1f', outfit: '#3b3f4a', accent: '#4a4f5c' }, '#4a5060', '#ff9a3c', 'neon'),
  A('rose', 'Rose', 'Sweet, with thorns.', { hair: 'long', accessory: 'bow', skin: SKINS[1]!, hairColor: '#e87aa4', outfit: '#d2557f', accent: '#ffd1e1' }, '#d2557f', '#ffd1e1', 'candy'),
  A('sage', 'Sage', 'Has read every book.', { hair: 'curly', accessory: 'glasses', skin: SKINS[5]!, hairColor: '#2a2420', outfit: '#7a8b3d', accent: '#1f1f26' }, '#7a8b3d', '#e9e6b0', 'wood'),
  A('nova', 'Nova', 'Born for the top rung.', { hair: 'bun', accessory: 'crown', skin: SKINS[4]!, hairColor: '#3a2a55', outfit: '#5b4ce0', accent: '#f2c14e' }, '#5b4ce0', '#f2c14e', 'arcade'),
  A('ward', 'Ward', 'Built like a fortress.', { hair: 'short', accessory: 'helmet', skin: SKINS[2]!, hairColor: '#3a2a20', outfit: '#6b7a8f', accent: '#a9b4c2' }, '#6b7a8f', '#e1e6ee', 'slate'),
  A('juniper', 'Juniper', 'Curious about everything.', { hair: 'curly', accessory: 'none', skin: SKINS[3]!, hairColor: '#8a4b2a', outfit: '#2e8b6e', accent: '#a8f0d4' }, '#2e8b6e', '#a8f0d4', 'harvest'),
];

export function getAvatar(id: string | null | undefined): Avatar {
  return AVATARS.find((a) => a.id === id) ?? AVATARS[0]!;
}

/* ---------------------------------------------------------- bot portraits */

const TIER_OUTFIT: Record<TierId, string> = {
  pawn: '#8a6a4b',
  knight: '#4f8a4a',
  bishop: '#7a4fa0',
  rook: '#3f6fb0',
  queen: '#b8423a',
  king: '#c49a2a',
};

const STYLE_LOOK: Record<PersonalityId, { hair: PortraitSpec['hair']; accessory: PortraitSpec['accessory']; accent: string }> = {
  attacker: { hair: 'spiky', accessory: 'horns', accent: '#9aa3b2' },
  grinder: { hair: 'short', accessory: 'glasses', accent: '#1f1f26' },
  trapper: { hair: 'short', accessory: 'hood', accent: '#3b3442' },
  turtle: { hair: 'short', accessory: 'helmet', accent: '#5f8a5a' },
  endgame: { hair: 'long', accessory: 'headband', accent: '#e8e2cf' },
  greedy: { hair: 'short', accessory: 'tophat', accent: '#2a2a30' },
  wildcard: { hair: 'curly', accessory: 'jester', accent: '#e0552d' },
  balanced: { hair: 'fringe', accessory: 'crown', accent: '#f2c14e' },
};

const HAIR_COLORS = ['#2b2420', '#5a3a22', '#8a4b2a', '#c98a3c', '#e8d38a', '#9a9a9a', '#1b1b1f', '#7a2f2f'];

/** Hairstyles that suit each look (a hood or helmet hides the hair anyway). */
const STYLE_HAIR: Record<PersonalityId, Array<PortraitSpec['hair']>> = {
  attacker: ['spiky', 'curly', 'long', 'short'],
  grinder: ['short', 'bun', 'long', 'fringe'],
  trapper: ['short'],
  turtle: ['short'],
  endgame: ['long', 'short', 'none', 'curly'],
  greedy: ['short', 'long', 'curly'],
  wildcard: ['curly', 'spiky', 'long'],
  balanced: ['fringe', 'long', 'short'],
};

/** A few bots with a beard or moustache, for character. */
const FACIAL: Record<string, PortraitSpec['facial']> = {
  hobb: 'beard',
  tock: 'moustache',
  galloway: 'beard',
  marlo: 'moustache',
  castellan: 'beard',
  halden: 'moustache',
  ozzie: 'beard',
  clatter: 'moustache',
};

/** Deterministic pixel portrait for a ladder bot: tier sets the outfit, style the look. */
export function botPortrait(b: Pick<BotDef, 'id' | 'tier' | 'personality'>): PortraitSpec {
  const look = STYLE_LOOK[b.personality];
  const hairs = STYLE_HAIR[b.personality];
  return {
    hair: hairs[Math.floor(seeded(b.id, 3) * hairs.length)] ?? look.hair,
    accessory: look.accessory,
    facial: FACIAL[b.id] ?? 'none',
    skin: SKINS[Math.floor(seeded(b.id, 1) * SKINS.length)]!,
    hairColor: HAIR_COLORS[Math.floor(seeded(b.id, 2) * HAIR_COLORS.length)]!,
    outfit: TIER_OUTFIT[b.tier],
    accent: look.accent,
  };
}

/** The "mirror" bot wears your avatar with a silver sheen. */
export function mirrorPortrait(a: Avatar): PortraitSpec {
  return { ...a.portrait, outfit: '#9aa3b2', accent: a.portrait.accent };
}
