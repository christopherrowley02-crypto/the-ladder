import { createContext, useContext } from 'react';
import type { AnalysisPreset } from '../analysis/types';

export interface Settings {
  matchBestOf: number;
  bossBestOf: number;
  analysisPreset: AnalysisPreset;
  boardTheme: string;
  pieceSet: string;
  moveConfirmation: boolean;
  showEvalBarInGame: boolean;
  sound: boolean;
  premoves: boolean;
  showLegalMoves: boolean;
  autoQueen: boolean;
  playerName: string;
  lastTcId: string;
  lastColor: 'w' | 'b' | 'random';
  theme: 'dark' | 'light' | 'system';
  /** Visual style: classic (plain), cozy (warm farmhouse pixel art) or neon (rainy night city). */
  look: Look;
  /** Chosen character (null until picked on first launch). */
  avatarId: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  matchBestOf: 3,
  bossBestOf: 5,
  analysisPreset: 'standard',
  boardTheme: 'slate',
  pieceSet: 'pixel',
  moveConfirmation: false,
  showEvalBarInGame: false,
  sound: true,
  premoves: true,
  showLegalMoves: true,
  autoQueen: false,
  playerName: 'You',
  lastTcId: '5+3',
  lastColor: 'random',
  theme: 'dark',
  look: 'cozy',
  avatarId: null,
};

export type Look = 'classic' | 'cozy' | 'neon';

export const LOOKS: Array<{ id: Look; name: string; blurb: string }> = [
  { id: 'cozy', name: 'Cozy', blurb: 'Warm farmhouse pixel art. Follows the time of day.' },
  { id: 'neon', name: 'Neon', blurb: 'Rainy night city, glowing signs, scanlines.' },
  { id: 'classic', name: 'Classic', blurb: 'Plain and simple.' },
];

export interface SettingsCtx {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}

export const SettingsContext = createContext<SettingsCtx>({ settings: DEFAULT_SETTINGS, update: () => {} });
export const useSettings = () => useContext(SettingsContext);

export interface BoardTheme {
  id: string;
  name: string;
  light: string;
  dark: string;
  /** Pixel texture laid over the squares. */
  pattern: 'dither' | 'grass' | 'speckle' | 'scan' | 'dots' | 'planks' | 'grid' | 'none';
  /** Frame colour around the board. */
  frame: string;
}

export const BOARD_THEMES: BoardTheme[] = [
  { id: 'farm', name: 'Farmhouse', light: '#e9c890', dark: '#b07a45', pattern: 'planks', frame: '#6b3f1f' },
  { id: 'harvest', name: 'Harvest', light: '#f4dfa8', dark: '#c9873f', pattern: 'speckle', frame: '#7a4a1f' },
  { id: 'twilight', name: 'Twilight', light: '#d9c3e8', dark: '#7f5fa6', pattern: 'dither', frame: '#4a3366' },
  { id: 'neon', name: 'Neon grid', light: '#3d2b6b', dark: '#211640', pattern: 'grid', frame: '#ff3ea5' },
  { id: 'slate', name: 'Slate', light: '#c9d1d9', dark: '#5d7186', pattern: 'none', frame: '#3b4a5c' },
  { id: 'wood', name: 'Wood', light: '#f0d9b5', dark: '#b58863', pattern: 'speckle', frame: '#6b4a2e' },
  { id: 'green', name: 'Tournament', light: '#eeeed2', dark: '#769656', pattern: 'none', frame: '#4c6b3a' },
  { id: 'meadow', name: 'Meadow', light: '#c6e29a', dark: '#6fa65a', pattern: 'grass', frame: '#3f6b33' },
  { id: 'sand', name: 'Desert', light: '#f2dfb4', dark: '#cfa267', pattern: 'dither', frame: '#8a6238' },
  { id: 'ocean', name: 'Ocean', light: '#cfe8f3', dark: '#5b93b5', pattern: 'dither', frame: '#2f5d7a' },
  { id: 'ice', name: 'Ice', light: '#e6eef3', dark: '#93b4c6', pattern: 'speckle', frame: '#5e8199' },
  { id: 'candy', name: 'Candy', light: '#fbe6ee', dark: '#e091b0', pattern: 'dots', frame: '#a8507a' },
  { id: 'arcade', name: 'Arcade', light: '#8f8fd6', dark: '#4a4a96', pattern: 'scan', frame: '#26265e' },
  { id: 'midnight', name: 'Midnight', light: '#8d96a8', dark: '#465063', pattern: 'dither', frame: '#262c38' },
  { id: 'stone', name: 'Stone', light: '#cfcac0', dark: '#8f887c', pattern: 'speckle', frame: '#5c574f' },
  { id: 'night', name: 'Night', light: '#9aa3ae', dark: '#3c4553', pattern: 'none', frame: '#232a35' },
];

export function boardTheme(id: string): BoardTheme {
  return BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0]!;
}
