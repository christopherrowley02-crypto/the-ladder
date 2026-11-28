# The Ladder

A browser chess trainer:

- Climb a ladder of 26 human-like bots, from beginner to master.
- Get an honest, encouraging analysis after every game.
- Watch a profile of you as a player grow, with an **estimated online rating (Lichess and Chess.com), shown as a range**.

It runs entirely in the browser, works offline after the first load (it's a PWA), and is built mobile-first.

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
| `src/bots` | Strength layer: move features, personalities, books, error model, think time, roster |
| `src/analysis` | Post-game analysis: engine pass, classification, phases, openings, time report, story, pattern detectors, focus points, background queue |
| `src/profile` | Glicko-2, play-quality model, rating combination, Lichess↔Chess.com conversion, profile stats, insights |
| `src/ladder` | Match rules and progression |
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

Untimed games and games against full-strength Stockfish never count toward the rating.

## Performance

- **Analysis speed** (measured in headless Chromium on a 4-core cloud VM *while all cores were busy with calibration jobs*): **0.20 s per position**. A 40-move game (80 positions) takes about 16 s; expect roughly 12–14 s on an idle mid-range laptop and perhaps 2× longer on a Chromebook.
- **Engine:** Stockfish lite build, 1.8 MB WASM, single-threaded (no special server headers needed).
- **Offline cache:** about 3.9 MB in total.

## Licences

- Stockfish (GPL-3.0): `public/engine/Copying.txt`, via the `stockfish` npm package. Because the app bundles a GPL engine, the project as a whole is GPL-3.0-or-later.
- Opening names: lichess-org/chess-openings (CC0).
- Calibration sample: public Lichess games (CC0); usernames and game ids removed.
- Rating conversion data: ChessGoals.com (cited).
