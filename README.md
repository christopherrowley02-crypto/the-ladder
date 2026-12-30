# The Ladder

A browser chess trainer:

- Climb a ladder of 26 human-like bots, from beginner to master.
- Get an honest, encouraging analysis after every game.
- Watch a profile of you as a player grow, with an **estimated online rating (Lichess and Chess.com), shown as a range**.
- Take a **20-game placement test** for a base rating and a **1–100 score for each skill** (opening, middlegame, endgame, calculation accuracy/depth/speed, blunder avoidance, clock management, converting wins, defence, opening knowledge, plus an opening-variety style dial). The scores keep updating from your last 40 games.
- **Play vs Yourself:** a bot built from your own games (your openings, habits, weak phases, mistake mix and clock use), at any rating from 800 to 2600.
- Pick a pixel-art character: each has its own piece colours and board. The bots have portraits and a word to say after each game.
- Three styles: **Cozy** (warm farmhouse pixel art, a valley that follows your time of day), **Neon** (a rainy night city with glowing signs and scanlines) and **Classic**. All the art is generated in code: 24×24 shaded portraits that blink, little walking characters, scenes, icons, board textures and frames. There are no image files.
- **Start over** at any time (Settings): erase everything and climb from zero, optionally keeping your character and preferences.

It runs entirely in the browser, works offline after the first load (it's a PWA), and is built mobile-first.

**Play it:** https://christopherrowley02-crypto.github.io/the-ladder/ — on a phone, add it to your home screen (Safari: Share → Add to Home Screen; Chrome: menu → Install app). Every push to `main` redeploys it via `.github/workflows/pages.yml`.

```bash
npm install          # also copies the Stockfish WASM build into public/engine
npm run dev          # http://localhost:5173
npm test             # unit + integration tests (uses the real engine in Node)
npm run build        # production build in dist/ (static; host anywhere)
npm run calibrate    # bot calibration (hours of engine time; see CALIBRATION.md)
```

See `PLAN.md` for the architecture and the spec points I changed (and why), `CALIBRATION.md` for how the bot ratings were measured, and `MAIA.md` for the Maia feasibility study.

## Layout

| Path | What it is |
|---|---|
| `src/core` | Pure maths: win%, accuracy, SEE, RNG, material, time controls |
| `src/engine` | UCI parsing and an async engine client (Web Worker in the browser, Node in scripts/tests) |
| `src/game` | Game session, clocks, rules, PGN |
| `src/bots` | Strength layer: move features, personalities, books, error model, think time, roster, the mirror bot |
| `src/analysis` | Post-game analysis: engine pass, classification, phases, openings, time report, story, pattern detectors, focus points, background queue |
| `src/profile` | Glicko-2, play-quality model, rating combination, Lichess↔Chess.com conversion, profile stats, insights, skill ratings |
| `src/ladder` | Match rules and progression |
| `src/placement` | Placement test: 20-game plan, adaptive opponent staircase, results |
| `src/ui/pixel` | Pixel-art engine: sprites, pieces, portraits, board textures, avatars |
| `src/db` | IndexedDB (Dexie) schema and backup/restore |
| `src/ui` | React screens and components |
| `scripts/` | Calibration pipeline, human-data fetcher, openings builder |

## How the analysis works (documented definitions)

**Engine pass.** Every position is evaluated by Stockfish 19 (lite NNUE) with a fixed **150,000 nodes** and MultiPV 2. Positions are sent with the move history, so repetitions are seen. It's the same every game, so stats are comparable. The *Fast* and *Deep* settings add a preview pass or a deeper re-check of critical moments; they never replace the Standard pass (PLAN R6).

**Win% and accuracy.**
- win% = `50 + 50·(2/(1+e^(−0.00368208·cp)) − 1)`, with cp clamped to ±1000 (Lichess).
- Move accuracy = `103.1668·e^(−0.04354·loss) − 3.1669`, clamped to 0–100.
- Game accuracy = the Lichess method: the mean of a volatility-weighted mean and a harmonic mean.

**Classification** (win%-points lost by the mover versus the engine's best move):

| Class | Rule |
|---|---|
| Best | engine move, or loss < 1 |
| Good | loss < 5 |
| Inaccuracy | 5–10 |
| Mistake | 10–20 |
| Blunder | ≥ 20 |
| Missed win | best kept ≥ 80%, the move played dropped below 60% |
| Book | still in opening theory |
| Forced | only legal move |
| **Brilliant** | sound sacrifice of ≥ 3 points, loss ≤ 1 |
| **Bold** | sound sacrifice of ≥ 1 point |
| **Creative** | loss < 2, not the engine's 1st/2nd choice, not book, a real choice existed, and an unusual feature (flank thrust, knight to the rim, king walk, back-rank retreat, quiet move instead of a winning capture, underpromotion) |

No error labels are given when the position is already decided (≥ 95% or ≤ 5% before and after). No celebration labels are given in decided positions, when answering a check, or with ≤ 3 legal moves.

**Leaving theory is never a mistake by itself.** The opening report says when theory ended and judges the move only by what it does to the position.

**Phases.**
- *Endgame* = six or fewer queens + rooks + minor pieces left.
- *Opening* = the first 10 moves. It extends up to move 15 while still in theory, and ends early once ten or fewer pieces remain.
- *Middlegame* = everything else.

**Pattern detectors** (each needs both a board condition and engine confirmation; tested on real positions):

- hung a piece
- missed a free piece
- missed mate (≤ 3)
- allowed mate (≤ 3)
- missed fork
- walked into a fork
- back-rank weakness
- didn't convert a winning position
- saved a lost position

## How the rating estimate works

1. **Results:** a Glicko-2 rating per time-control category from your timed games against the bots. Each bot's rating comes from calibration, with its uncertainty used as the opponent's RD.
2. **Play quality:** your average per-game quality score, mapped to a rating by a curve fitted on ~2,000 real rated Lichess games. Those games were analysed with exactly the same engine settings as yours (see `CALIBRATION.md`).
3. **Combined** by inverse-variance weighting, plus ±35 for calibration uncertainty. Shown as the **80% range** and the most likely value.
4. **Chess.com** values are converted from the Lichess estimate with the ChessGoals.com rank-matched table (July 2026). This is approximate; below Chess.com 500 it is extrapolated and flagged.

Untimed games, games against full-strength Stockfish and games against your mirror never count toward the rating.

## How the skill scores work

Each skill is a quantity measured on your analysed games, compared with real Lichess players of known rating who were analysed the same way (`scripts/norms`, 521 games, results in `SKILLS.md`). For each skill a curve `E[value | rating, time control]` is fitted, and your value is read back through it ("this part of your game plays like a ~X-rated player"). The result is mapped onto 1–100 by `(rating − 400) / 24`, so a Lichess 1600 ≈ 50.

Single skills are noisy, so scores use **partial pooling**: each skill starts at your overall rating (with a ±250 prior) and moves away from it as that skill's own evidence builds up. Every score shows its ±, and the app says when a score still mostly reflects your overall level.

- *Opening play, middlegame, endgame*: move accuracy in contested positions (win% 10–90) in each phase.
- *Calculation accuracy*: finding the move when the second-best move is ≥ 10 win%-points worse.
- *Calculation depth*: finding the engine's move where a depth-2 "quick look" picks something else.
- *Calculation speed*: accuracy on the moves you play faster than your usual pace.
- *Blunder avoidance*: how rarely you lose ≥ 20 win%-points in a contested position.
- *Defence*: accuracy when you're worse (10–35% winning chances).
- *Opening knowledge*: how many of your moves stay in opening theory.
- *Under time pressure* and *converting wins* are shown as raw numbers but not scored: they happen too rarely per game to measure reliably. Definitions that showed no link to rating were dropped, and are listed in `SKILLS.md`.
- *Opening variety* is a style dial, not a skill.

In a check with 20 real games from 1550–1700-rated players, the placement test gave a base rating of 1520 (80% range 1400–1640), with skill scores of 46–57 (±7–10).

The placement test plays 6 rapid, 10 blitz and 4 bullet games against ladder bots picked by a staircase (±200 points per result at first, then ±120, then ±70), rotating bot styles.

## Performance

- **Analysis speed** (measured in headless Chromium on a 4-core cloud VM *while all cores were busy with calibration jobs*): **0.20 s per position**. A 40-move game (80 positions) takes about 16 s; expect roughly 12–14 s on an idle mid-range laptop and perhaps 2× longer on a Chromebook.
- **Drawing on phones** (emulated phone, CPU slowed 6×, share of the main thread in use while nothing is being touched): the ladder screen went from 55–88% to 8–9%, and a timed game from 20–27% to 4–5%. Scenes are one 160×64 canvas repainted 12–20 times a second (paused off-screen); portraits, pieces and board textures are tiny generated PNGs; clock ticks re-render only the clock.
- **Analysis during a game** runs at about a quarter of full speed, so it doesn't compete with the game or heat the phone. Searches are limited by nodes, not time, so results are identical.
- **Engine:** Stockfish lite build, 1.8 MB WASM, single-threaded (no special server headers needed).
- **Offline cache:** about 3.9 MB in total.

## Licences

- Stockfish (GPL-3.0): `public/engine/Copying.txt`, via the `stockfish` npm package. Because the app bundles a GPL engine, the project as a whole is GPL-3.0-or-later.
- Opening names: lichess-org/chess-openings (CC0).
- Calibration sample: public Lichess games (CC0); usernames and game ids removed.
- Rating conversion data: ChessGoals.com (cited).
- Pixel font: Pixelify Sans, © The Pixelify Sans Project Authors (SIL Open Font License 1.1), via `@fontsource/pixelify-sans`.
