import type { PersonalityId } from './personalities';

/**
 * A line from the opponent when a game ends, by personality. Purely flavour.
 * Perspective: the bot is talking to you.
 */
type Outcome = 'botWon' | 'botLost' | 'draw';
type Lines = Record<Outcome, string[]>;

const LINES: Record<PersonalityId | 'mirror' | 'engine', Lines> = {
  attacker: {
    botWon: ['Fortune favours the bold!', 'Your king looked lonely, so I visited.', 'Never apologise for an attack.'],
    botLost: ['My attack ran out of fuel. Rematch?', 'You defended like a wall. Respect.', 'I regret nothing. Well, maybe that sacrifice.'],
    draw: ['Half a point and a lot of fireworks.', 'Not the knockout I wanted.'],
  },
  grinder: {
    botWon: ['Slow and steady.', 'One small edge, then another.', 'Patience is a piece too.'],
    botLost: ['You squeezed harder than I did.', 'Well ground. Good game.', 'I blinked first.'],
    draw: ['Nothing to squeeze. Fair result.', 'A proper fight to a standstill.'],
  },
  trapper: {
    botWon: ['That piece looked free, didn’t it?', 'Hehe. Gotcha.', 'Always check what the bait is guarding.'],
    botLost: ['You saw right through me.', 'Not a single nibble. Impressive.', 'Note to self: new traps needed.'],
    draw: ['We both stepped around the traps.', 'Too careful for me today.'],
  },
  turtle: {
    botWon: ['Safety first, and last.', 'Nothing hanging, nothing lost.', 'Solid wins games.'],
    botLost: ['You cracked the shell. Well played.', 'I hid, but you found me.', 'Too passive. My mistake, your win.'],
    draw: ['Safe and sound — for both of us.', 'A draw. Very comfortable.'],
  },
  endgame: {
    botWon: ['Endgames are where the truth lives.', 'Pawns are the soul of chess.', 'Trade down, then out-technique.'],
    botLost: ['Excellent technique. I’m impressed.', 'You never let me reach my endgame.', 'You out-calculated me there.'],
    draw: ['Opposite bishops say hello.', 'Theoretical draw. Beautifully held.'],
  },
  greedy: {
    botWon: ['Mmm, material.', 'A pawn is a pawn is a pawn.', 'I’ll take that. And that.'],
    botLost: ['Maybe I shouldn’t have eaten that one.', 'Poisoned! Again!', 'Greed is good, until it isn’t.'],
    draw: ['Even material, sad stomach.', 'Nothing left to grab.'],
  },
  wildcard: {
    botWon: ['Bet you’ve never seen that opening before.', 'Chaos is a ladder.', 'Weird wins are still wins.'],
    botLost: ['You tamed the chaos. Nice!', 'My wild idea was a bit too wild.', 'Next time, something even stranger.'],
    draw: ['Strange game. Fair ending.', 'Chaos called it even.'],
  },
  balanced: {
    botWon: ['Good game. Keep climbing.', 'Close one. Look at move twenty.', 'Well fought — review the critical moment.'],
    botLost: ['Well played. You earned that.', 'Excellent game. You were better today.', 'Good game. The rung is yours.'],
    draw: ['A fair result. Good game.', 'Evenly matched.'],
  },
  mirror: {
    botWon: ['So that’s what it feels like.', 'I know all your tricks. I invented them.', 'Same habits — I just had the better day.'],
    botLost: ['You’re better than yourself. Confusing, but nice.', 'You beat me. Which means I beat me?', 'Fine. You’re the original.'],
    draw: ['Perfectly matched. Of course.', 'Who would have guessed? A draw.'],
  },
  engine: {
    botWon: ['Evaluation: +∞.', 'Mate found.'],
    botLost: ['Error. This was not in my evaluation.', 'Recalculating...'],
    draw: ['0.00', 'Draw by insufficient mistakes.'],
  },
};

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A deterministic line for this game (same game → same line). */
export function banter(who: PersonalityId | 'mirror' | 'engine', userScore: number, seed: string): string {
  const outcome: Outcome = userScore === 1 ? 'botLost' : userScore === 0 ? 'botWon' : 'draw';
  const list = LINES[who][outcome];
  return list[hash(seed) % list.length]!;
}
