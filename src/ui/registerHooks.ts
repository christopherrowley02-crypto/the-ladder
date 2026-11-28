import { onGameSaved } from './gameFlow';
import { onLadderGameSaved } from '../ladder/progress';

/** Side effects that run whenever a finished game is saved. */
onGameSaved(async (g) => {
  await onLadderGameSaved(g);
});
