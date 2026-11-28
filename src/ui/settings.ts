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
}

export const DEFAULT_SETTINGS: Settings = {
  matchBestOf: 3,
  bossBestOf: 5,
  analysisPreset: 'standard',
  boardTheme: 'slate',
  pieceSet: 'classic',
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
};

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
}

export const BOARD_THEMES: BoardTheme[] = [
  { id: 'slate', name: 'Slate', light: '#c9d1d9', dark: '#5d7186' },
  { id: 'wood', name: 'Wood', light: '#f0d9b5', dark: '#b58863' },
  { id: 'green', name: 'Tournament', light: '#eeeed2', dark: '#769656' },
  { id: 'ice', name: 'Ice', light: '#dee3e6', dark: '#8ca2ad' },
  { id: 'night', name: 'Night', light: '#9aa3ae', dark: '#3c4553' },
];

export function boardTheme(id: string): BoardTheme {
  return BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0]!;
}
