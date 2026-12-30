import { onGameSaved } from './gameFlow';
import { onLadderGameSaved } from '../ladder/progress';
import { analysisQueue } from '../analysis/queue';
import { onPlacementGameSaved } from '../placement/placement';
import { getActiveSession } from './activeGame';

analysisQueue.isPlaying = () => {
  const s = getActiveSession();
  return !!s && !s.over;
};

/** Side effects that run whenever a finished game is saved. */
onGameSaved(async (g) => {
  await onLadderGameSaved(g);
});
onGameSaved(async (g) => {
  await onPlacementGameSaved(g);
});
onGameSaved(async (g) => {
  if (g.id !== undefined) await analysisQueue.enqueue(g.id);
});
