import { existsSync, readFileSync } from 'node:fs';
import { ROSTER } from '../../src/bots/roster';
import { initialSkill } from '../../src/bots/params';
import { ccToLichess } from '../../src/profile/conversion';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const DATA = 'calibration-data';
/**
 * Calibration iteration (CAL_ITER env, default 1). Iteration 1 files are named
 * gauntlet.shardK.jsonl; later iterations gauntlet-itN.shardK.jsonl, so re-tuned skills
 * get fresh games. Skills for the run come from calibration-data/skills.json.
 */
export const ITER = Number(process.env.CAL_ITER ?? 1);
export const iterFile = (base: string) => (ITER === 1 ? base : `${base}-it${ITER}`);

/** Skills used for the current calibration iteration (bot id → skill). */
export function loadSkills(): Record<string, number> {
  const p = `${DATA}/skills.json`;
  const base: Record<string, number> = {};
  for (const b of ROSTER) base[b.id] = initialSkill(b.designRating);
  if (existsSync(p)) Object.assign(base, JSON.parse(readFileSync(p, 'utf8')));
  return base;
}

/** Design target expressed on the Lichess blitz scale (what calibration measures). */
export function targetLichessBlitz(designRating: number): number {
  return ccToLichess(designRating, 'blitz').rating;
}

export const SF_LEVELS = [1350, 1500, 1700, 1900, 2100, 2300, 2500];

export interface Job {
  id: string;
  white: string;
  black: string;
  seed: number;
}

/** Deterministic job list: neighbours at distance 1 and 2, colours alternating; SF anchors. */
export function buildJobs(gamesPerPair: number, anchorGames: number): Job[] {
  const jobs: Job[] = [];
  let seed = 1000;
  for (let i = 0; i < ROSTER.length; i++)
    for (const d of [1, 2]) {
      const j = i + d;
      if (j >= ROSTER.length) continue;
      const a = ROSTER[i]!.id;
      const b = ROSTER[j]!.id;
      const n = d === 1 ? gamesPerPair : Math.ceil(gamesPerPair / 2);
      for (let g = 0; g < n; g++) jobs.push({ id: `${a}-${b}-${g}`, white: g % 2 ? b : a, black: g % 2 ? a : b, seed: seed++ });
    }
  for (const bot of ROSTER) {
    const t = targetLichessBlitz(bot.designRating);
    const near = SF_LEVELS.filter((l) => Math.abs(l - t) <= 250);
    for (const l of near)
      for (let g = 0; g < anchorGames; g++) jobs.push({ id: `${bot.id}-sf${l}-${g}`, white: g % 2 ? `sf${l}` : bot.id, black: g % 2 ? bot.id : `sf${l}`, seed: seed++ });
  }
  return jobs;
}
