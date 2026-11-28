import type { PatternId } from './index';

/** Display info for pattern tags. `positive` patterns are things you did well. */
export const PATTERN_INFO: Record<PatternId, { label: string; positive: boolean; advice: string }> = {
  hungPiece: { label: 'Hung a piece', positive: false, advice: 'Before every move, ask: "after this, what can my opponent capture?"' },
  missedFreeCapture: { label: 'Missed a free piece', positive: false, advice: "After every opponent move, check what it left undefended — the free piece is often right there." },
  missedMate: { label: 'Missed a mate', positive: false, advice: 'When the enemy king is short of squares, look at every check first.' },
  allowedMate: { label: 'Allowed a mate', positive: false, advice: "Check your opponent's forcing moves — checks and captures — before you move." },
  missedFork: { label: 'Missed a fork', positive: false, advice: 'Look for squares where one piece (especially a knight) hits two targets at once.' },
  allowedFork: { label: 'Walked into a fork', positive: false, advice: 'Watch out for enemy knights two jumps away from two of your pieces or your king.' },
  backRank: { label: 'Back-rank weakness', positive: false, advice: 'Give your king an escape square (luft) — e.g. h3 or g3 — once the position calms down.' },
  notConverted: { label: "Didn't convert a winning position", positive: false, advice: 'When winning, trade pieces, remove counterplay and avoid unnecessary risks.' },
  savedLost: { label: 'Saved a lost position', positive: true, advice: 'Great resilience — keep making your opponent prove it.' },
};
