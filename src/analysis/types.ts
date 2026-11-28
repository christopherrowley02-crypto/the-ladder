/** Stored analysis types. Full definitions are filled in by the analysis engine (M4). */
export type AnalysisPreset = 'fast' | 'standard' | 'deep';

export interface StoredAnalysis {
  gameId: number;
  version: number;
  preset: AnalysisPreset;
  createdAt: number;
  /** Analysis payload (see analysis/analyzeGame.ts GameAnalysis). */
  data: unknown;
}
