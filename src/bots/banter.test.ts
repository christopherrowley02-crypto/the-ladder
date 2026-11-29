import { describe, expect, it } from 'vitest';
import { banter } from './banter';

describe('banter', () => {
  it('is deterministic per game and depends on the result', () => {
    expect(banter('attacker', 1, 'abc')).toBe(banter('attacker', 1, 'abc'));
    const lost = new Set(Array.from({ length: 20 }, (_, i) => banter('greedy', 1, `g${i}`)));
    const won = new Set(Array.from({ length: 20 }, (_, i) => banter('greedy', 0, `g${i}`)));
    expect([...lost].some((l) => won.has(l))).toBe(false);
    expect(banter('mirror', 0.5, 'x').length).toBeGreaterThan(0);
  });
});
