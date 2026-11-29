# Calibration report

Generated 2026-11-29T03:32:15.513Z by `npm run calibrate` (scripts/cal/fit.ts), calibration iteration 4. All ratings are on the **Lichess** scale unless marked; Chess.com equivalents use the ChessGoals table (approximate).

## Method (summary)

1. **Human sample.** Public rated Lichess games (bullet 1+0/2+1, blitz 3+0/5+0, rapid 10+0), usernames stripped, stratified to ≤ 25 games per 100-point rating bin. Every game is analysed with the app’s own STANDARD analysis (150k nodes/position, lite NNUE).
2. **Quality model.** Per category we fit the forward curve E[feature | rating] (linear) and its per-game spread, then *invert* it. The feature with the best resolution is used: **contestedAccuracy**. Resolution per 1000 rating points per σ: contested accuracy 1.17, all-move accuracy 0.80, log mean loss 0.73. "Contested" = moves played while the mover's win% was between 10 and 90; moves in already-decided positions inflate accuracy and blur the signal.
3. **Bot games.** Bots play their neighbours one and two rungs away (colours alternating, untimed, the same code as the app). A subset is analysed exactly like the human games, giving each bot a *quality-implied rating* per category.
4. **Labels.** Per category, quality-implied rating is fitted as a weighted linear function of bot skill; each label is the curve at the bot’s skill plus half of its own residual (its personality’s effect, shrunk for noise). The ± is a 95% interval combining the curve’s uncertainty, the bot’s own estimate and the human model’s floor.
5. **Cross-checks.** Bradley–Terry maximum likelihood over the bot-vs-bot results (50-round bootstrap) shows whether the labels are in the right order and how far apart bots are *from each other*. Bots near Stockfish’s `UCI_Elo` range also play `UCI_LimitStrength` Stockfish (100 ms/move); that column is for sanity only.
6. **Re-tuning.** Bot skills for this iteration were set by inverting the previous iteration’s skill → quality curve so that each bot’s move quality matches humans at its target (see `calibration-data/retune.md`). In iteration 1 the upper half of the ladder played with *better-than-any-human* accuracy (engine-like play with rare blunders), so the skill range was compressed to the human-like part.

## Data

- Human game-sides analysed: 2508 (bullet 804, blitz 900, rapid 804).
- Bot-vs-bot games: 1110; vs Stockfish UCI_Elo: 216; bot games analysed: 408.
- Decisive results: 1077, draws: 33, adjudicated: 809.

## Human quality model

### bullet

n = 767 game-sides, ratings 755–2624, per-game correlation with rating r = 0.33. Curve: E[feature] = 82.78 + 4.45·(rating−1500)/1000; σ = 6.34 + -2.08·x; model floor ±149.

| Bin centre | Game-sides | Implied rating of bin mean |
|---|---|---|
| 850 | 35 | 863 |
| 950 | 39 | 1410 |
| 1050 | 38 | 785 |
| 1150 | 44 | 1423 |
| 1250 | 43 | 985 |
| 1350 | 31 | 1856 |
| 1450 | 52 | 1147 |
| 1550 | 39 | 1274 |
| 1650 | 48 | 1582 |
| 1750 | 56 | 1561 |
| 1850 | 55 | 2040 |
| 1950 | 49 | 2006 |
| 2050 | 50 | 2033 |
| 2150 | 48 | 2031 |
| 2250 | 44 | 2318 |
| 2350 | 48 | 2352 |
| 2450 | 29 | 2642 |
| 2550 | 13 | 2502 |

### blitz

n = 886 game-sides, ratings 753–2651, per-game correlation with rating r = 0.48. Curve: E[feature] = 84.91 + 5.84·(rating−1500)/1000; σ = 5.64 + -2.09·x; model floor ±89.

| Bin centre | Game-sides | Implied rating of bin mean |
|---|---|---|
| 850 | 42 | 819 |
| 950 | 51 | 888 |
| 1050 | 43 | 1370 |
| 1150 | 62 | 945 |
| 1250 | 37 | 1295 |
| 1350 | 50 | 1512 |
| 1450 | 46 | 1499 |
| 1550 | 46 | 1512 |
| 1650 | 49 | 1639 |
| 1750 | 59 | 1711 |
| 1850 | 47 | 1967 |
| 1950 | 54 | 1760 |
| 2050 | 46 | 2203 |
| 2150 | 49 | 2042 |
| 2250 | 43 | 2128 |
| 2350 | 67 | 2310 |
| 2450 | 39 | 2500 |
| 2550 | 47 | 2658 |

### rapid

n = 792 game-sides, ratings 756–2504, per-game correlation with rating r = 0.55. Curve: E[feature] = 84.71 + 7.64·(rating−1500)/1000; σ = 5.45 + -2.74·x; model floor ±115.

| Bin centre | Game-sides | Implied rating of bin mean |
|---|---|---|
| 850 | 36 | 738 |
| 950 | 48 | 696 |
| 1050 | 48 | 1238 |
| 1150 | 33 | 1290 |
| 1250 | 51 | 1473 |
| 1350 | 41 | 1287 |
| 1450 | 63 | 1633 |
| 1550 | 48 | 1466 |
| 1650 | 42 | 1374 |
| 1750 | 44 | 1851 |
| 1850 | 51 | 1919 |
| 1950 | 51 | 1806 |
| 2050 | 49 | 2068 |
| 2150 | 52 | 2088 |
| 2250 | 35 | 2216 |
| 2350 | 42 | 2294 |
| 2450 | 51 | 2524 |

## Label curves

| Category | Q(s) = q0 + q1·s | Between-bot scatter τ | Bots used |
|---|---|---|---|
| bullet | 503 + 6043·s | ±0 | 23 |
| blitz | 311 + 4872·s | ±0 | 26 |
| rapid | 623 + 3712·s | ±0 | 26 |

Personality offsets (pooled over bots of that style, 95% intervals): **move quality** relative to the blitz label curve, and **results** — bot-vs-bot strength relative to a linear fit on skill.

| Style | Bots | Move-quality offset | Results offset (bot-vs-bot Elo) | Reading |
|---|---|---|---|---|
| greedy | 3 | +142 ±266 | +17 ±68 | within noise |
| trapper | 4 | +85 ±213 | -1 ±54 | within noise |
| attacker | 5 | +40 ±181 | -19 ±48 | within noise |
| turtle | 3 | +36 ±231 | +16 ±61 | within noise |
| grinder | 4 | -17 ±166 | +20 ±58 | within noise |
| endgame | 3 | -37 ±189 | +33 ±57 | within noise |
| balanced | 1 | -53 ±316 | +32 ±152 | within noise |
| wildcard | 3 | -141 ±198 | -44 ±52 | within noise |

No style shows a strength effect in both views. Labels therefore follow the curve.

Rank agreement between blitz labels and bot-vs-bot strength (Spearman): **0.98**.

## Bots

| # | Bot | Style | Skill | Design (CC-style) | Target (Lichess blitz) | Quality-implied blitz | **Blitz label** ±95% | Bullet | Rapid | ≈ Chess.com blitz | Bot-vs-bot (rel.) | SF view | Games |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Pip | greedy | 0.112 | 400 | 1023 | 807 ±307 (17g) | **857** ±236 | 1180 | 1038 | 155 | -324 ±139 | 1225 | 45 |
| 2 | Bumble | attacker | 0.123 | 470 | 1070 | 973 ±205 (39g) | **911** ±231 | 1247 | 1079 | 235 | -325 ±170 | 1222 | 75 |
| 3 | Dot | turtle | 0.135 | 540 | 1118 | 1035 ±202 (39g) | **969** ±226 | 1319 | 1124 | 321 | -305 ±140 | 1239 | 94 |
| 4 | Scamp | trapper | 0.146 | 610 | 1167 | 914 ±299 (17g) | **1023** ±221 | 1386 | 1165 | 401 | -308 ±109 | 1237 | 94 |
| 5 | Captain Clatter (boss) | attacker | 0.157 | 680 | 1212 | 1256 ±237 (23g) | **1076** ±217 | 1452 | 1205 | 479 | -346 ±113 | 1201 | 94 |
| 6 | Mira | greedy | 0.168 | 750 | 1258 | 1384 ±228 (23g) | **1130** ±213 | 1518 | 1246 | 557 | -282 ±115 | 1273 | 98 |
| 7 | Hobb | grinder | 0.179 | 820 | 1304 | 932 ±265 (22g) | **1183** ±209 | 1585 | 1287 | 635 | -207 ±115 | 1358 | 98 |
| 8 | Juno | wildcard | 0.190 | 890 | 1353 | 881 ±206 (41g) | **1237** ±206 | 1651 | 1328 | 718 | -201 ±86 | 1378 | 98 |
| 9 | Tock | endgame | 0.201 | 960 | 1399 | 1263 ±263 (18g) | **1290** ±203 | 1718 | 1369 | 800 | -160 ±88 | 1416 | 98 |
| 10 | Sir Galloway (boss) | trapper | 0.212 | 1030 | 1445 | 1422 ±234 (21g) | **1344** ±200 | 1784 | 1410 | 877 | -92 ±105 | 1468 | 98 |
| 11 | Wren | attacker | 0.223 | 1100 | 1490 | 1594 ±218 (22g) | **1398** ±197 | 1851 | 1450 | 958 | -91 ±92 | 1467 | 102 |
| 12 | Pell | turtle | 0.234 | 1170 | 1537 | 1413 ±226 (23g) | **1451** ±195 | 1917 | 1491 | 1040 | -57 ±110 | 1520 | 102 |
| 13 | Quill | trapper | 0.247 | 1255 | 1593 | 1812 ±199 (23g) | **1515** ±193 | 1996 | 1539 | 1136 | -64 ±94 | 1496 | 102 |
| 14 | Marlo | greedy | 0.260 | 1340 | 1648 | 1715 ±202 (24g) | **1578** ±191 | 2074 | 1588 | 1233 | 21 ±105 | 1611 | 98 |
| 15 | The Abbess (boss) | grinder | 0.273 | 1425 | 1703 | 1567 ±163 (48g) | **1641** ±190 | 2153 | 1636 | 1330 | 38 ±104 | 1636 | 102 |
| 16 | Fenn | wildcard | 0.287 | 1510 | 1761 | 1439 ±168 (48g) | **1709** ±190 | 2238 | 1688 | 1434 | -23 ±74 | 1623 | 98 |
| 17 | Ozzie | endgame | 0.300 | 1595 | 1817 | 1703 ±158 (47g) | **1773** ±190 | 2316 | 1736 | 1530 | 212 ±98 | 1879 | 98 |
| 18 | Riva | attacker | 0.313 | 1680 | 1871 | 1616 ±212 (23g) | **1836** ±190 | 2395 | 1784 | 1627 | 97 ±80 | 1794 | 102 |
| 19 | Bram | turtle | 0.326 | 1765 | 1926 | 1961 ±189 (23g) | **1899** ±192 | 2473 | 1833 | 1723 | 170 ±87 | 1920 | 102 |
| 20 | The Castellan (boss) | grinder | 0.339 | 1850 | 1980 | 1939 ±148 (47g) | **1963** ±193 | 2552 | 1881 | 1822 | 191 ±115 | 1970 | 98 |
| 21 | Selene | trapper | 0.352 | 1935 | 2036 | 2008 ±183 (24g) | **2026** ±195 | 2630 | 1929 | 1918 | 201 ±132 | 2005 | 98 |
| 22 | Kestrel | attacker | 0.370 | 2045 | 2109 | 2138 ±175 (24g) | **2114** ±199 | 2739 | 1996 | 2052 | 254 ±140 | 2108 | 102 |
| 23 | The Dowager (boss) | endgame | 0.387 | 2155 | 2181 | 2182 ±137 (48g) | **2197** ±204 | 2842 | 2059 | 2180 | 279 ±120 | 2150 | 98 |
| 24 | Vex | wildcard | 0.404 | 2265 | 2252 | 2385 ±160 (24g) | **2279** ±209 | 2945 | 2122 | 2306 | 364 ±133 | 2281 | 102 |
| 25 | Halden | grinder | 0.421 | 2375 | 2324 | 2487 ±156 (23g) | **2362** ±215 | 3047 | 2185 | 2431 | 476 ±138 | 2413 | 87 |
| 26 | The Monarch (boss) | balanced | 0.439 | 2485 | 2400 | 2397 ±161 (23g) | **2450** ±221 | 3156 | 2252 | 2562 | 483 ±152 | 2435 | 53 |

## Adjacent-rung separation

Two views of the step between consecutive rungs: the label step (human scale, from move quality) and the bot-vs-bot Elo step with its ~95% interval (assuming independence).

| Lower → upper | Label step | Bot-vs-bot Δ | ±95% | Bot-vs-bot verdict |
|---|---|---|---|---|
| Pip → Bumble | +54 | -1 | ±220 | **inverted** |
| Bumble → Dot | +58 | 20 | ±220 | ordered, not significant |
| Dot → Scamp | +54 | -3 | ±178 | **inverted** |
| Scamp → Captain Clatter | +53 | -38 | ±157 | **inverted** |
| Captain Clatter → Mira | +54 | 64 | ±161 | ordered, not significant |
| Mira → Hobb | +53 | 75 | ±163 | ordered, not significant |
| Hobb → Juno | +54 | 5 | ±144 | ordered, not significant |
| Juno → Tock | +53 | 41 | ±123 | ordered, not significant |
| Tock → Sir Galloway | +54 | 68 | ±137 | ordered, not significant |
| Sir Galloway → Wren | +54 | 1 | ±140 | ordered, not significant |
| Wren → Pell | +53 | 35 | ±143 | ordered, not significant |
| Pell → Quill | +64 | -8 | ±145 | **inverted** |
| Quill → Marlo | +63 | 85 | ±142 | ordered, not significant |
| Marlo → The Abbess | +63 | 17 | ±148 | ordered, not significant |
| The Abbess → Fenn | +68 | -61 | ±128 | **inverted** |
| Fenn → Ozzie | +64 | 234 | ±123 | clearly stronger |
| Ozzie → Riva | +63 | -114 | ±126 | **inverted** |
| Riva → Bram | +63 | 73 | ±118 | ordered, not significant |
| Bram → The Castellan | +64 | 21 | ±144 | ordered, not significant |
| The Castellan → Selene | +63 | 10 | ±175 | ordered, not significant |
| Selene → Kestrel | +88 | 53 | ±193 | ordered, not significant |
| Kestrel → The Dowager | +83 | 25 | ±185 | ordered, not significant |
| The Dowager → Vex | +82 | 85 | ±179 | ordered, not significant |
| Vex → Halden | +83 | 112 | ±191 | ordered, not significant |
| Halden → The Monarch | +88 | 7 | ±205 | ordered, not significant |

Tier to tier (boss vs previous boss):

- Captain Clatter → Sir Galloway: bot-vs-bot +254 ±154 (clearly stronger).
- Sir Galloway → The Abbess: bot-vs-bot +130 ±148 (not significant).
- The Abbess → The Castellan: bot-vs-bot +154 ±155 (not significant).
- The Castellan → The Dowager: bot-vs-bot +88 ±166 (not significant).
- The Dowager → The Monarch: bot-vs-bot +204 ±193 (clearly stronger).

Summary: 1 of 25 adjacent steps are statistically clear bot-vs-bot, 6 are inverted.

## Discussion and limitations

- **Move quality is a weak per-game signal.** The per-game correlation between contestedAccuracy and rating is bullet r = 0.33, blitz r = 0.48, rapid r = 0.55. One game pins a rating only to within roughly ±1,000 points; the estimate becomes useful over dozens of games. The app therefore leans on results (Glicko-2) early and lets quality contribute as games accumulate, with honest ranges.
- **Bots are not humans.** A bot’s label says its *move quality* matches humans of that rating. Bots separate from *each other* less than the labels suggest (see the step table): against one another, adjacent rungs are only a few Elo apart, tiers clearly so. Whether a human finds rung n+1 harder in exactly the labelled proportion can only be measured with human games against the bots — your own Glicko-2 results do exactly that over time, which is why the rating estimate combines both views.
- **Adjudication.** 809 of 1326 calibration games were adjudicated (a ≥ 7-pawn advantage for 12 plies counts as a win; a dead-level 60-ply stretch after move 60 as a draw). This assumes the leader converts, which slightly flatters stronger bots at the bottom, where real beginners often fail to convert.
- **Coverage.** The human sample starts at Lichess 753. Ratings below that (Chess.com ≈ 300–400) are extrapolated along the fitted line; the bottom rungs' labels are least certain.
- **Stockfish anchor.** `UCI_Elo` is calibrated against computer opponents at long time controls with the full network; here it runs the lite network at 100 ms/move. Its column is for sanity only.
- **Range vs design.** The ladder measures Lichess blitz 857–2450 (≈ Chess.com 155–2562); the design asked for ≈ Chess.com 400–2485. The bottom rung is 245 points below its target (400); the top rung is 77 points above its target (2485). Another iteration re-derives skills from this curve (see below).
- **Another iteration:** `CAL_ITER=4 npx tsx scripts/cal/retune.ts --from-curve`, then with `CAL_ITER=5`: `scripts/run-sharded.ts scripts/cal/gauntlet.ts 4 --games 30 --anchor 4`, `scripts/run-sharded.ts scripts/cal/analyzeBots.ts 4 --per-bot 24`, `scripts/cal/fit.ts`.
- **Reproduce:** `npx tsx scripts/fetch-human.ts` (then `--crawl <cat>` to fill thin rating bins), then `npm run calibrate`. Every step is resumable. Raw per-game results are in `calibration-data/*.jsonl`.

