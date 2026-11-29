# Skill norms

Generated 2026-11-29T04:09:45.961Z by `scripts/norms/fit-norms.ts` from 521 rated Lichess games (stratified by rating and time control), analysed with the app’s STANDARD analysis plus its depth-2 "quick look" pass.

Each skill is a quantity measured on your own analysed games. For each one we fit `E[value] = c0 + c1·(rating − 1500)/1000 + offset[time control]` on the human sample and invert it: your score says which rating typically produces your value, mapped onto 1–100 by `(rating − 400) / 24` (Lichess 1600 ≈ 50, 2800 ≈ 100). Time-control offsets mean a bullet game is compared with bullet players.

| Skill | What it measures | Observations | Per game | Slope per 1000 pts | Bullet / rapid offset | Signal (r) | ± after 40 games | Scored? |
|---|---|---|---|---|---|---|---|---|
| Opening play | Move accuracy in the first phase of the game (contested positions). | 9971 | 9.6 | 6.783 | -1.898 / -0.918 | 0.21 | ±180 | yes |
| Middlegame | Move accuracy in the middlegame (contested positions). | 11640 | 11.2 | 7.986 | -2.114 / -0.568 | 0.17 | ±205 | yes |
| Endgame | Move accuracy once few pieces remain (contested positions). | 7089 | 6.8 | 5.217 | -3.879 / 1.745 | 0.12 | ±372 | yes |
| Calculation accuracy | Finding the move in positions where only one move holds. | 3653 | 3.5 | 0.147 | -0.049 / 0.015 | 0.16 | ±388 | yes |
| Calculation depth | Finding the engine’s move in positions where a quick (depth-2) look picks something else, i.e. the move needs deeper calculation. | 10998 | 10.6 | 0.093 | -0.037 / 0.025 | 0.09 | ±389 | yes |
| Calculation speed | Move accuracy on the moves you play faster than your usual pace (contested positions). | 14687 | 14.1 | 5.097 | -2.733 / 0.072 | 0.14 | ±224 | yes |
| Blunder avoidance | How rarely you make big errors (≥ 20% winning chances) in contested positions. | 28700 | 27.5 | 0.046 | -0.015 / 0.002 | 0.10 | ±223 | yes |
| Under time pressure | Move accuracy with little time left (under 10% of your starting clock, at least 10 s), in contested positions. | 1308 | 1.3 | 1.847 | -6.182 / 5.557 | 0.03 | ±2929 | no: too imprecise |
| Converting wins | Winning the games where you reached a winning position. | 473 | 0.5 | 0.094 | -0.077 / 0.017 | 0.11 | ±1623 | no: too imprecise |
| Defence | Move accuracy when you are worse (10–35% winning chances). | 4289 | 4.1 | 2.499 | -0.603 / 0.883 | 0.07 | ±784 | yes |
| Opening knowledge | How many of your moves stay within known opening theory. | 1042 | 1.0 | 0.493 | -0.443 / 0.101 | 0.18 | ±634 | yes |

**Which skills are scored.** A skill is scored if its value rises with rating in the human sample and about 40 typical games would pin it, on their own evidence, to within ±1000 rating points. "Per game" is how many observations one player-game yields on average; "± after 40 games" is that skill's own precision.

**Partial pooling.** Single skills are noisy (see the ± column), so the app does not report the raw inversion. Each skill starts at your overall rating, with a ±250-point prior (an assumption about how far one skill typically sits from a player’s overall level), and moves away from it as that skill’s own evidence accumulates. The score shown is the combined estimate, with its ±; the app says when a score still comes mostly from your overall rating. Precise skills (opening, middlegame, blunder avoidance) move quickly; noisy ones move slowly.

**Definitions tried and dropped** because they showed no positive link to rating in this sample: *share of moves played out of time trouble* (stronger players spend their clock and get low more often), *extra time spent on critical moves* relative to your usual pace, and *saving lost games* (at low ratings the opponent often gives the win back, so it measures the opponent as much as you). Time is measured instead as accuracy under time pressure, and defence as accuracy when worse. Calculation speed was first measured on only-move positions, which are too rare (under 2 per game) to be useful; it is now accuracy on your faster-than-usual moves.

**Opening variety** is a style dial, not a skill: the normalised entropy of your first two moves as each colour across recent games (100 = you rarely repeat yourself).

Small per-observation correlations are normal: one move says little about a player. Scores pool many moves and games, and each shows ± its uncertainty (with a 1.5× allowance for moves within a game being correlated). Skills marked "needs more games" have fewer observations than their minimum.
