/**
 * Downloads a sample of public, rated Lichess arena games for calibration (PLAN R2).
 *
 * Privacy: only ratings, moves (UCI), clocks, time control and result are kept.
 * Usernames and game ids are used transiently to cap games-per-player and are not
 * written to disk.
 *
 * Usage:
 *   npx tsx scripts/fetch-human.ts [--per-player 2] [--max-per-cat 700]
 *     Pulls games from recently finished arenas.
 *   npx tsx scripts/fetch-human.ts --crawl blitz --min 900 --max 2500 --target 30 --budget 400
 *     Fills thin 100-point rating bins by following players' recent rated games
 *     (snowballing through opponents, since pairing keeps ratings close).
 * Re-running appends (dedup by move-sequence hash).
 */
import { Chess } from 'chess.js';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

export interface HumanGame {
  cat: 'bullet' | 'blitz' | 'rapid';
  tc: string;
  wr: number;
  br: number;
  /** 1 = white won, 0.5 draw, 0 black won */
  result: number;
  status: string;
  moves: string;
  /** Remaining clock after each move, centiseconds. */
  clocks: number[];
  hash: string;
}

const OUT_DIR = 'calibration-data';
const OUT = `${OUT_DIR}/human-games.json`;
const args = process.argv.slice(2);
const arg = (k: string, d: number) => {
  const i = args.indexOf(k);
  return i >= 0 ? Number(args[i + 1]) : d;
};
const PER_PLAYER = arg('--per-player', 2);
const MAX_PER_CAT = arg('--max-per-cat', 700);

function category(limit: number, inc: number): HumanGame['cat'] | null {
  const est = limit + 40 * inc;
  if (limit < 60) return null; // ultra/hyper-bullet: not representative of 1+0 play
  if (est < 180) return 'bullet';
  if (est < 480) return 'blitz';
  if (est < 1500) return 'rapid';
  return null;
}

async function getJson(url: string, accept = 'application/json'): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const r = await fetch(url, { headers: { Accept: accept, 'User-Agent': 'the-ladder-calibration/0.1 (personal chess training app)' } });
    if (r.status === 429) {
      console.log('rate limited; waiting 65 s');
      await new Promise((res) => setTimeout(res, 65_000));
      continue;
    }
    if (!r.ok) throw new Error(`${url} -> ${r.status}`);
    return await r.text();
  }
  throw new Error(`gave up on ${url}`);
}

interface LichessGame {
  variant: string;
  rated: boolean;
  status: string;
  winner?: 'white' | 'black';
  moves: string;
  clocks?: number[];
  clock?: { initial: number; increment: number };
  players: Record<'white' | 'black', { user?: { name: string }; rating?: number; berserk?: boolean; provisional?: boolean }>;
}

const KEEP_STATUS = new Set(['mate', 'resign', 'outoftime', 'draw', 'stalemate', 'timeout']);

/** Validate + convert a Lichess game. Returns null if it fails the filters. */
function convert(g: LichessGame, cat: HumanGame['cat']): HumanGame | null {
  if (g.variant !== 'standard' || !g.rated || !KEEP_STATUS.has(g.status) || !g.clock) return null;
  if (category(g.clock.initial, g.clock.increment) !== cat) return null;
  const w = g.players.white;
  const b = g.players.black;
  if (!w.rating || !b.rating || w.berserk || b.berserk || w.provisional || b.provisional) return null;
  if (Math.abs(w.rating - b.rating) > 300) return null;
  const sans = g.moves.split(' ').filter(Boolean);
  if (sans.length < 20 || !g.clocks || g.clocks.length < sans.length) return null;
  const c = new Chess();
  const ucis: string[] = [];
  try {
    for (const s of sans) ucis.push(c.move(s).lan);
  } catch {
    return null;
  }
  const moves = ucis.join(' ');
  const hash = createHash('sha1').update(moves + w.rating + b.rating).digest('hex').slice(0, 16);
  return {
    cat,
    tc: `${g.clock.initial}+${g.clock.increment}`,
    wr: w.rating,
    br: b.rating,
    result: g.winner === 'white' ? 1 : g.winner === 'black' ? 0 : 0.5,
    status: g.status,
    moves,
    clocks: g.clocks.slice(0, sans.length),
    hash,
  };
}

const binOf = (g: { wr: number; br: number }) => Math.floor((g.wr + g.br) / 2 / 100) * 100;

async function crawl(cat: HumanGame['cat'], min: number, max: number, target: number, budget: number) {
  const existing: HumanGame[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : [];
  const seen = new Set(existing.map((g) => g.hash));
  const count = new Map<number, number>();
  for (const g of existing) if (g.cat === cat) count.set(binOf(g), (count.get(binOf(g)) ?? 0) + 1);
  const need = (r: number) => {
    const bin = Math.floor(r / 100) * 100;
    return bin >= min && bin < max ? target - (count.get(bin) ?? 0) : -1;
  };
  // Seed players from finished arenas' results (any time control).
  const tours = JSON.parse(await getJson('https://lichess.org/api/tournament')) as { finished: Array<{ id: string }> };
  const queue = new Map<string, number>();
  const visited = new Set<string>();
  for (const t of tours.finished.slice(0, 12)) {
    const text = await getJson(`https://lichess.org/api/tournament/${t.id}/results?nb=600`, 'application/x-ndjson');
    for (const line of text.split('\n').filter(Boolean)) {
      const r = JSON.parse(line) as { username: string; rating: number };
      queue.set(r.username, r.rating);
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  console.log(`seeded ${queue.size} players`);
  const added: HumanGame[] = [];
  let requests = 0;
  while (requests < budget) {
    // Pick the queued player whose rating bin is most under-filled.
    let best: string | null = null;
    let bestNeed = 0;
    for (const [u, r] of queue) {
      const n = need(r);
      if (n > bestNeed) {
        bestNeed = n;
        best = u;
      }
    }
    if (!best) break;
    queue.delete(best);
    visited.add(best);
    requests++;
    let text = '';
    try {
      text = await getJson(
        `https://lichess.org/api/games/user/${encodeURIComponent(best)}?max=8&rated=true&perfType=${cat}&clocks=true&moves=true&evals=false&opening=false&finished=true`,
        'application/x-ndjson',
      );
    } catch (e) {
      console.log('skip', String(e).slice(0, 80));
      continue;
    }
    let kept = 0;
    for (const line of text.split('\n').filter(Boolean)) {
      const g = JSON.parse(line) as LichessGame;
      for (const side of ['white', 'black'] as const) {
        const p = g.players[side];
        const name = p.user?.name;
        if (name && p.rating && !visited.has(name)) queue.set(name, p.rating);
      }
      if (kept >= 2) continue;
      const h = convert(g, cat);
      if (!h || seen.has(h.hash) || need((h.wr + h.br) / 2) <= 0) continue;
      seen.add(h.hash);
      added.push(h);
      count.set(binOf(h), (count.get(binOf(h)) ?? 0) + 1);
      kept++;
    }
    if (requests % 25 === 0) console.log(`requests ${requests}, added ${added.length}, queue ${queue.size}`);
    await new Promise((r) => setTimeout(r, 700));
  }
  writeFileSync(OUT, JSON.stringify([...existing, ...added]));
  const bins = [...count.entries()].sort((a, b) => a[0] - b[0]).map(([b, n]) => `${b}:${n}`);
  console.log(`crawl ${cat}: added ${added.length} in ${requests} requests. bins: ${bins.join(' ')}`);
}

async function main() {
  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
  const ci = args.indexOf('--crawl');
  if (ci >= 0) {
    await crawl(args[ci + 1] as HumanGame['cat'], arg('--min', 900), arg('--max', 2500), arg('--target', 30), arg('--budget', 400));
    return;
  }
  const existing: HumanGame[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : [];
  const seen = new Set(existing.map((g) => g.hash));
  const perCat: Record<string, number> = { bullet: 0, blitz: 0, rapid: 0 };
  for (const g of existing) perCat[g.cat] = (perCat[g.cat] ?? 0) + 1;

  const tours = JSON.parse(await getJson('https://lichess.org/api/tournament')) as {
    finished: Array<{ id: string; fullName: string; clock: { limit: number; increment: number }; variant: { key: string }; nbPlayers: number }>;
  };
  const finished = tours.finished.filter((t) => t.variant.key === 'standard' && category(t.clock.limit, t.clock.increment));
  console.log(`finished standard arenas: ${finished.length}`);
  const added: HumanGame[] = [];

  for (const t of finished) {
    const cat = category(t.clock.limit, t.clock.increment)!;
    if ((perCat[cat] ?? 0) >= MAX_PER_CAT) continue;
    console.log(`fetching ${t.fullName} (${t.nbPlayers} players, ${cat})`);
    const text = await getJson(`https://lichess.org/api/tournament/${t.id}/games?moves=true&clocks=true&evals=false&opening=false`, 'application/x-ndjson');
    const games = text
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as LichessGame);
    // Shuffle so the per-player cap doesn't always keep the same rounds.
    games.sort(() => Math.random() - 0.5);
    const perPlayer = new Map<string, number>();
    let kept = 0;
    for (const g of games) {
      if ((perCat[cat] ?? 0) >= MAX_PER_CAT) break;
      if (g.variant !== 'standard' || !g.rated || !KEEP_STATUS.has(g.status)) continue;
      const w = g.players.white;
      const b = g.players.black;
      if (!w.rating || !b.rating || w.berserk || b.berserk || w.provisional || b.provisional) continue;
      if (Math.abs(w.rating - b.rating) > 300) continue;
      const wn = w.user?.name ?? '?';
      const bn = b.user?.name ?? '?';
      if ((perPlayer.get(wn) ?? 0) >= PER_PLAYER || (perPlayer.get(bn) ?? 0) >= PER_PLAYER) continue;
      const sans = g.moves.split(' ').filter(Boolean);
      if (sans.length < 20 || !g.clocks || g.clocks.length < sans.length) continue;
      const c = new Chess();
      const ucis: string[] = [];
      try {
        for (const s of sans) ucis.push(c.move(s).lan);
      } catch {
        continue;
      }
      const moves = ucis.join(' ');
      const hash = createHash('sha1').update(moves + w.rating + b.rating).digest('hex').slice(0, 16);
      if (seen.has(hash)) continue;
      seen.add(hash);
      perPlayer.set(wn, (perPlayer.get(wn) ?? 0) + 1);
      perPlayer.set(bn, (perPlayer.get(bn) ?? 0) + 1);
      added.push({
        cat,
        tc: `${t.clock.limit}+${t.clock.increment}`,
        wr: w.rating,
        br: b.rating,
        result: g.winner === 'white' ? 1 : g.winner === 'black' ? 0 : 0.5,
        status: g.status,
        moves,
        clocks: g.clocks.slice(0, sans.length),
        hash,
      });
      perCat[cat] = (perCat[cat] ?? 0) + 1;
      kept++;
    }
    console.log(`  kept ${kept} of ${games.length}`);
    await new Promise((r) => setTimeout(r, 1500));
  }
  const all = [...existing, ...added];
  writeFileSync(OUT, JSON.stringify(all));
  const hist: Record<string, Record<number, number>> = {};
  for (const g of all) {
    const bin = Math.floor((g.wr + g.br) / 2 / 200) * 200;
    (hist[g.cat] ??= {})[bin] = (hist[g.cat]![bin] ?? 0) + 1;
  }
  console.log(`added ${added.length}; total ${all.length}`, perCat);
  console.log('games per 200-pt bin of mean rating:', JSON.stringify(hist));
}

void main();
