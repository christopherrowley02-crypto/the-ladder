import { describe, expect, it } from 'vitest';
import { createPacer } from './pace';

function setup(busy: () => boolean) {
  const t = { now: 0 };
  return { t, pace: createPacer(busy, () => t.now, async (ms) => void (t.now += ms)) };
}

describe('analysis pacing', () => {
  it('runs flat out when no game is on', async () => {
    const { t, pace } = setup(() => false);
    for (let i = 0; i < 5; i++) {
      await pace();
      t.now += 100;
    }
    expect(t.now).toBe(500);
  });

  it('rests three times as long as it works during a game', async () => {
    const { t, pace } = setup(() => true);
    await pace();
    t.now += 100;
    await pace();
    expect(t.now).toBe(400);
  });

  it('caps the rest and picks up again as soon as the game ends', async () => {
    let playing = true;
    const { t, pace } = setup(() => playing && t.now < 10_500);
    await pace();
    t.now += 10_000;
    await pace();
    expect(t.now).toBeGreaterThanOrEqual(10_500);
    expect(t.now).toBeLessThan(11_000);
    playing = false;
  });
});
