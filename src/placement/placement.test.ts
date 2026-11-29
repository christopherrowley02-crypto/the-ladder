import { describe, expect, it } from 'vitest';
import { newPlacement, nextGame, recordGame, PLACEMENT_PLAN, PLACEMENT_GAMES, pickOpponent, stepFor, rungForRating } from './placement';
import { getTimeControl } from '../core/timeControl';
import { botRating, ROSTER } from '../bots/roster';
import type { GameRecord } from '../game/types';

const game = (id: number, botId: string, result: GameRecord['result'], userColor: 'w' | 'b' = 'w') => ({ id, botId, result, userColor, tcId: '5+0', mode: 'placement' }) as GameRecord;

describe('placement plan', () => {
  it('has 20 games across bullet, blitz and rapid', () => {
    expect(PLACEMENT_GAMES).toBe(20);
    const cats = PLACEMENT_PLAN.map((t) => getTimeControl(t).category);
    expect(cats.filter((c) => c === 'rapid')).toHaveLength(6);
    expect(cats.filter((c) => c === 'blitz')).toHaveLength(10);
    expect(cats.filter((c) => c === 'bullet')).toHaveLength(4);
  });

  it('climbs after wins and drops after losses, with shrinking steps', () => {
    let s = newPlacement(1400, 0.1);
    const g0 = nextGame(s)!;
    s = recordGame(s, game(1, g0.bot.id, '1-0'));
    expect(s.target).toBe(1400 + stepFor(0));
    s = recordGame(s, game(2, nextGame(s)!.bot.id, '1-0', 'b'));
    expect(s.target).toBe(1400);
    expect(stepFor(15)).toBeLessThan(stepFor(0));
  });

  it('alternates colours and rotates opponent styles', () => {
    let s = newPlacement(1500, 0.9);
    const styles = new Set<string>();
    const colors: string[] = [];
    for (let i = 0; i < 8; i++) {
      const n = nextGame(s)!;
      colors.push(n.color);
      styles.add(ROSTER.find((b) => b.id === n.bot.id)!.personality);
      s = recordGame(s, game(i + 1, n.bot.id, '1/2-1/2', n.color));
    }
    expect(colors.slice(0, 4)).toEqual(['b', 'w', 'b', 'w']);
    expect(styles.size).toBeGreaterThanOrEqual(4);
  });

  it('picks an opponent near the target', () => {
    const s = { ...newPlacement(1900), games: [] };
    expect(Math.abs(botRating(pickOpponent(s), 'blitz').rating - 1900)).toBeLessThan(250);
  });

  it('finishes after 20 games and ignores duplicates', () => {
    let s = newPlacement(1400);
    for (let i = 0; i < 20; i++) s = recordGame(s, game(i + 1, nextGame(s)!.bot.id, '1-0'));
    expect(s.finishedAt).toBeDefined();
    expect(nextGame(s)).toBeNull();
    expect(recordGame(s, game(5, 'pip', '1-0')).games).toHaveLength(20);
  });

  it('jumps the ladder to a rung below your rating', () => {
    expect(rungForRating(700)).toBe(0);
    const r = rungForRating(1800);
    expect(botRating(ROSTER[r]!, 'blitz').rating).toBeLessThanOrEqual(1750);
    expect(r).toBeGreaterThan(5);
  });
});

describe('base rating', () => {
  const est = (cat: 'bullet' | 'blitz' | 'rapid', mostLikely: number, se: number) => ({ cat, current: { cat, mostLikely, se } }) as never;
  it('blends categories by certainty', async () => {
    const { baseRating } = await import('./placement');
    const r = baseRating({ bullet: est('bullet', 1400, 200), blitz: est('blitz', 1600, 80), rapid: { cat: 'rapid', current: null } as never });
    expect(r!.mostLikely).toBeGreaterThan(1550);
    expect(r!.mostLikely).toBeLessThan(1600);
    expect(r!.low).toBeLessThan(r!.mostLikely);
    expect(r!.cats).toEqual(['bullet', 'blitz']);
  });
  it('is null with no estimates', async () => {
    const { baseRating } = await import('./placement');
    const none = { cat: 'blitz', current: null } as never;
    expect(baseRating({ bullet: none, blitz: none, rapid: none })).toBeNull();
  });
});
